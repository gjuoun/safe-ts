import { describe, expect, test } from "bun:test";
import { Runtime, signal } from "@gjuoun/safe-ts";
import { Scope } from "@gjuoun/safe-ts/internal";
import { render } from "@gjuoun/safe-ui";
import { popScope, pushScope } from "@gjuoun/safe-ui/defer";
import { jsx } from "@gjuoun/safe-ui/jsx-runtime";
import { createStringHost } from "../src/backend.ts";
import { serializeChildren } from "../src/serialize.ts";
import { SFrag } from "../src/snode.ts";

const renderTree = (build: () => unknown): { root: SFrag; outcome: string } => {
	const host = createStringHost();
	const scope = new Scope();
	pushScope(scope);
	const out = Runtime.runSync(render(() => build() as Node, undefined, host));
	const node = out._tag === "success" ? out.value : undefined;
	popScope();
	const root = new SFrag();
	if (node !== undefined) root.appendChild(node as never);
	return { root, outcome: out._tag };
};

describe("render under the string host", () => {
	test("elements, text, and marker comments serialize", () => {
		const { root, outcome } = renderTree(() =>
			jsx("div", { class: "app", children: ["hi ", 42, null] }),
		);
		expect(outcome).toBe("success");
		expect(serializeChildren(root)).toBe('<div class="app">hi 42</div>');
	});
	test("dynamic child gets a comment-bracketed region", () => {
		const count = signal(0);
		const { root } = renderTree(() => jsx("p", { children: [count] }));
		expect(serializeChildren(root)).toBe("<p><!--[c-->0<!--]--></p>");
	});
	test("input props: value, checked, class serialize; on*/ref/use: skip", () => {
		let refEl: unknown;
		const { root } = renderTree(() =>
			jsx("input", {
				type: "checkbox",
				value: "abc",
				checked: true,
				class: "box",
				style: { color: "red", fontSize: "12px" },
				onClick: () => {},
				ref: (el: Element) => {
					refEl = el;
				},
			}),
		);
		const html = serializeChildren(root);
		expect(html).toContain('type="checkbox"');
		expect(html).toContain('value="abc"');
		expect(html).toContain("checked");
		expect(html).toContain('class="box"');
		expect(html).toContain('style="color:red;font-size:12px;"');
		expect(html).not.toContain("onclick");
		expect(html).not.toContain("ref");
		expect(refEl).toBeUndefined();
	});
	test("a signal write after the render scope closes does not reach the serialized tree", async () => {
		const theme = signal("dark");
		const { root } = renderTree(() => jsx("div", { class: theme }));
		expect(serializeChildren(root)).toBe('<div class="dark"></div>');
		theme("light");
		await new Promise((r) => setTimeout(r, 10));
		expect(serializeChildren(root)).toBe('<div class="dark"></div>');
	});
});
