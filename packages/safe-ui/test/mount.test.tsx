import { afterEach, beforeEach, expect, test } from "bun:test";
import { Safe } from "@gjuoun/safe-ts";
import { Window } from "happy-dom";
import { mount, signal } from "../src/index.ts";

let window: Window;
let host: HTMLElement;

const install = (): void => {
	window = new Window({ url: "http://localhost/" });
	const document = window.document as unknown as Document;
	globalThis.document = document;
	host = document.createElement("div");
	document.body.appendChild(host);
};

beforeEach(install);
afterEach(() => {
	window.close();
});

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

const Counter = Safe.component(function* () {
	const count = signal(0);
	return <p data-count>{count}</p>;
});

test("mount appends the tree into the target", async () => {
	const app = mount(() => Counter(), host);
	await tick();
	expect(host.querySelector("[data-count]")).not.toBeNull();
	expect(host.textContent).toContain("0");
	await app.dispose();
});

test("dispose removes the tree and resolves done", async () => {
	const app = mount(() => Counter(), host);
	await tick();
	expect(host.childNodes.length).toBeGreaterThan(0);

	await app.dispose();
	expect(host.childNodes.length).toBe(0);
	await app.done;
});

test("dispose fires the component's own defers", async () => {
	let cleaned = 0;
	const Widget = Safe.component(function* () {
		yield* Safe.defer(() => {
			cleaned++;
		});
		return <span>w</span>;
	});

	const app = mount(() => Widget(), host);
	await tick();
	expect(cleaned).toBe(0);

	await app.dispose();
	expect(cleaned).toBe(1);
});

test("an external signal disposes the mount", async () => {
	const controller = new AbortController();
	const app = mount(() => Counter(), host, { signal: controller.signal });
	await tick();
	expect(host.childNodes.length).toBeGreaterThan(0);

	controller.abort();
	await app.done;
	expect(host.childNodes.length).toBe(0);
});

test("mounting twice into the same target keeps both trees until disposed", async () => {
	const first = mount(() => Counter(), host);
	const second = mount(() => Counter(), host);
	await tick();
	expect(host.querySelectorAll("[data-count]").length).toBe(2);

	await first.dispose();
	expect(host.querySelectorAll("[data-count]").length).toBe(1);

	await second.dispose();
	expect(host.querySelectorAll("[data-count]").length).toBe(0);
});
