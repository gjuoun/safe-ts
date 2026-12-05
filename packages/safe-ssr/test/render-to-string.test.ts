import { describe, expect, test } from "bun:test";
import { signal } from "@gjuoun/safe-ts";
import { component, Show } from "@gjuoun/safe-ui";
import { jsx } from "@gjuoun/safe-ui/jsx-runtime";
import { renderToString } from "../src/render.ts";

describe("renderToString", () => {
	test("static tree with root envelope", async () => {
		const { html } = await renderToString(() => jsx("div", { children: "hi" }));
		expect(html).toBe("<!--[--><div>hi</div><!--]-->");
	});
	test("dynamic text emits a [c region", async () => {
		const count = signal(0);
		const { html } = await renderToString(() => jsx("p", { children: [count] }));
		expect(html).toBe("<!--[--><p><!--[c-->0<!--]--></p><!--]-->");
	});
	test("Show emits a [b region inside the [c region", async () => {
		const on = signal(true);
		const { html } = await renderToString(() =>
			jsx("div", {
				children: Show({
					when: () => on(),
					children: () => jsx("b", { children: "yes" }),
					fallback: () => jsx("i", { children: "no" }),
				}),
			}),
		);
		expect(html).toBe("<!--[--><div><!--[c--><!--[b0--><b>yes</b><!--]--><!--]--></div><!--]-->");
	});
	test("component (materialize) emits [m region and settles", async () => {
		const Widget = component(function* () {
			return jsx("span", { children: "w" });
		});
		const { html } = await renderToString(() => jsx("div", { children: jsx(Widget, {}) }));
		expect(html).toContain("<!--[mk-->");
		expect(html).toContain("<span>w</span>");
	});
	test("escaping applies inside dynamic regions", async () => {
		const text = signal("<img onerror=x>");
		const { html } = await renderToString(() => jsx("p", { children: [text] }));
		expect(html).toContain("&lt;img onerror=x&gt;");
		expect(html).not.toContain("<img onerror=x>");
	});
});
