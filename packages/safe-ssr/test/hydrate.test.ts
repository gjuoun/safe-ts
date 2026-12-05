import { describe, expect, test } from "bun:test";
import { signal } from "@gjuoun/safe-ts";
import { component, Show } from "@gjuoun/safe-ui";
import { jsx } from "@gjuoun/safe-ui/jsx-runtime";
import { Window } from "happy-dom";
import { hydrate } from "../src/hydrate.ts";
import { renderToString } from "../src/render.ts";

const mountInDom = async (html: string) => {
	const window = new Window({ url: "http://localhost/" });
	Object.defineProperty(globalThis, "document", { value: window.document, configurable: true });
	document.body.innerHTML = html;
	return { window, document: window.document as unknown as Document };
};

const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 10));

describe("hydrate", () => {
	test("adopts server DOM and binds watches", async () => {
		const count = signal(0);
		const App = () =>
			jsx("div", {
				"data-root": true,
				children: [
					jsx("h1", { children: [count] }),
					jsx("button", { "data-btn": true, onClick: () => count(count() + 1), children: "+1" }),
				],
			});

		const { html } = await renderToString(() => App());
		const { document } = await mountInDom(html);
		const rootBefore = document.querySelector("[data-root]");
		const btn = document.querySelector("[data-btn]") as Element;

		const handle = hydrate(() => App(), document.body);
		await tick();

		expect(document.querySelector("[data-root]")).toBe(rootBefore);
		expect(rootBefore?.textContent).toContain("0");

		(btn as HTMLButtonElement).click();
		await tick();
		expect(rootBefore?.textContent).toContain("1");
		await handle.dispose();
	});

	test("component (materialize) region adopts server DOM when slot matches", async () => {
		const Widget = component(function* () {
			return jsx("span", { "data-w": true, children: "w" });
		});
		const App = () => jsx("div", { "data-root": true, children: jsx(Widget, {}) });
		const { html } = await renderToString(() => App());
		const { document } = await mountInDom(html);
		const span = document.querySelector("[data-w]");

		const handle = hydrate(() => App(), document.body);
		await tick();
		expect(document.querySelector("[data-w]")).toBe(span);
		await handle.dispose();
	});

	test("Show branch claims matching [b region", async () => {
		const on = signal(true);
		const App = () =>
			jsx("div", {
				"data-root": true,
				children: Show({
					when: () => on(),
					children: () => jsx("b", { children: "yes" }),
					fallback: () => jsx("i", { children: "no" }),
				}),
			});
		const { html } = await renderToString(() => App());
		const { document } = await mountInDom(html);
		const before = document.querySelector("b");

		const handle = hydrate(() => App(), document.body);
		await tick();
		expect(document.querySelector("b")).toBe(before);
		on(false);
		await tick();
		expect(document.querySelector("i")?.textContent).toBe("no");
		await handle.dispose();
	});
});
