import { describe, expect, test } from "bun:test";
import { Safe } from "@gjuoun/safe-ts";
import { Window } from "happy-dom";
import { hydrate } from "../src/hydrate.ts";
import { renderToStringAsync } from "../src/render.ts";
import { App, type Todo, type TodoApi } from "./app.tsx";

const fixture: Todo[] = [
	{ userId: 1, id: 1, title: "write plan", completed: false },
	{ userId: 1, id: 2, title: "ship pr", completed: true },
	{ userId: 1, id: 3, title: "review", completed: false },
];

const fixtureApi = (calls: string[]): TodoApi => ({
	list: () => {
		calls.push("list");
		return Safe.ok(fixture);
	},
	create: (title) => {
		calls.push(`create ${title}`);
		return Safe.ok({ userId: 1, id: 4, title, completed: false });
	},
	update: (todo) => {
		calls.push(`update ${todo.id}`);
		return Safe.ok(todo);
	},
	remove: (id) => {
		calls.push(`remove ${id}`);
		return Safe.ok({});
	},
});

const mountInDom = async (html: string): Promise<Document> => {
	const win = new Window({ url: "http://localhost/" });
	const globals: Record<string, object> = {
		document: win.document,
		Node: win.Node,
		Event: win.Event,
		KeyboardEvent: win.KeyboardEvent,
		InputEvent: win.InputEvent,
		HTMLElement: win.HTMLElement,
		HTMLInputElement: win.HTMLInputElement,
		HTMLFormElement: win.HTMLFormElement,
		HTMLButtonElement: win.HTMLButtonElement,
		HTMLSpanElement: win.HTMLSpanElement,
		Comment: win.Comment,
		Text: win.Text,
		DocumentFragment: win.DocumentFragment,
	};
	for (const [name, value] of Object.entries(globals)) {
		Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
	}
	document.body.innerHTML = html;
	return document;
};

const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 20));

const input = (root: ParentNode, selector: string): HTMLInputElement => {
	const el = root.querySelector(selector);
	if (!(el instanceof HTMLInputElement)) throw new Error(`${selector} not found`);
	return el;
};

const title = (li: Element): HTMLButtonElement => {
	const el = li.querySelector("[data-title]");
	if (!(el instanceof HTMLButtonElement)) throw new Error("title not found");
	return el;
};

const emit = (el: Element, event: Event): void => {
	el.dispatchEvent(event);
};

describe("todo app SSR + hydrate", () => {
	test("renderToStringAsync emits [mk + list regions + checked", async () => {
		const { html } = await renderToStringAsync(() => App(fixtureApi([])));
		expect(html).toContain("<!--[mk-->");
		expect(html).toContain('data-id="1"');
		expect(html).toContain('data-id="3"');
		expect(html).toContain("write plan");
		expect(html).toContain("checked");
		expect(html).toContain('class="done"');
		expect(html).toContain("<!--[c-->");
		expect(html).not.toContain("loading…");
	});

	test("hydrate adopts the list; add, edit, toggle, remove reconcile", async () => {
		const calls: string[] = [];
		const api = fixtureApi(calls);
		const { html } = await renderToStringAsync(() => App(api));
		const document = await mountInDom(html);
		const listBefore = document.querySelector("[data-list]");
		const itemsBefore = [...document.querySelectorAll("li[data-id]")];

		const handle = hydrate(() => App(api), document.body);
		await tick();

		expect(document.querySelector("[data-list]")).toBe(listBefore);
		const itemsNow = [...document.querySelectorAll("li[data-id]")];
		for (const [i, li] of itemsBefore.entries()) expect(itemsNow[i]).toBe(li);

		const firstLi = itemsBefore[0];
		if (firstLi === undefined) throw new Error("missing row");
		input(firstLi, "input[type=checkbox]").click();
		await tick();
		expect(firstLi.getAttribute("class")).toBe("done");
		expect(calls).toContain("update 1");

		title(firstLi).click();
		await tick();
		const editor = input(firstLi, "input[data-edit]");
		expect(editor.value).toBe("write plan");
		editor.value = "write the plan";
		emit(editor, new Event("input", { bubbles: true }));
		emit(editor, new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
		await tick();
		const firstAfterEdit = document.querySelector('li[data-id="1"]');
		expect(firstAfterEdit === null ? "" : firstAfterEdit.textContent).toContain("write the plan");
		expect(calls.filter((c) => c === "update 1").length).toBe(2);

		const secondLi = itemsBefore[1];
		if (secondLi === undefined) throw new Error("missing row");
		title(secondLi).click();
		await tick();
		const cancelEditor = input(secondLi, "input[data-edit]");
		cancelEditor.value = "discarded";
		emit(cancelEditor, new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
		await tick();
		expect(title(secondLi).textContent).toBe("ship pr");
		expect(calls.filter((c) => c === "update 2").length).toBe(0);

		const addInput = input(document, "[data-new]");
		addInput.value = "new item";
		emit(addInput, new Event("input", { bubbles: true }));
		const form = document.querySelector("[data-form]");
		if (!(form instanceof HTMLFormElement)) throw new Error("form not found");
		emit(form, new Event("submit", { bubbles: true, cancelable: true }));
		await tick();
		expect(document.querySelectorAll("li[data-id]").length).toBe(4);
		expect(calls).toContain("create new item");

		const del = secondLi.querySelector("[data-del]");
		if (!(del instanceof HTMLButtonElement)) throw new Error("delete not found");
		del.click();
		await tick();
		expect(document.querySelectorAll("li[data-id]").length).toBe(3);
		expect(document.querySelector('li[data-id="2"]')).toBeNull();
		expect(document.querySelector("[data-list]")).toBe(listBefore);
		expect(calls).toContain("remove 2");

		await handle.dispose();
	});
});
