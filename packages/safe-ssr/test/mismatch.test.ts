import { describe, expect, test } from "bun:test";
import { signal } from "@gjuoun/safe-ts";
import { Show } from "@gjuoun/safe-ui";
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

describe("hydrate mismatch handling", () => {
	test("no root marker falls back to mount (fresh render)", async () => {
		const { document } = await mountInDom("<div>plain</div>");
		const App = () => jsx("p", { "data-x": true, children: "hi" });
		const handle = hydrate(() => App(), document.body);
		await new Promise((r) => setTimeout(r, 10));
		expect(document.querySelector("[data-x]")?.textContent).toBe("hi");
		await handle.dispose();
	});
	test("no root marker + recover:false throws", async () => {
		const { document } = await mountInDom("<div>plain</div>");
		expect(() =>
			hydrate(() => jsx("p", { children: "x" }), document.body, { recover: false }),
		).toThrow();
	});
	test("a broken branch marker rebuilds only that region", async () => {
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
		const broken = html.replace("<!--[b0-->", "<!--[b9-->");
		const { document } = await mountInDom(broken);
		const reasons: string[] = [];
		const handle = hydrate(() => App(), document.body, { onMismatch: (r) => reasons.push(r) });
		await new Promise((r) => setTimeout(r, 15));
		expect(reasons.length).toBeGreaterThan(0);
		expect(document.querySelector("b")?.textContent).toBe("yes");
		expect(document.querySelector("[data-root]")?.childNodes.length).toBeGreaterThan(0);
		await handle.dispose();
	});
});
