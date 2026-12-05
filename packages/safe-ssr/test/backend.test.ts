import { describe, expect, test } from "bun:test";
import { createStringHost } from "../src/backend.ts";
import { serialize } from "../src/serialize.ts";
import type { SComment, SElement, SFrag, SText } from "../src/snode.ts";

const host = createStringHost();

describe("string host nodes", () => {
	test("element append/remove/sibling wiring", () => {
		const div = host.createElement("div") as unknown as SElement;
		const a = host.createText("a") as unknown as SText;
		const b = host.createText("b") as unknown as SText;
		div.appendChild(a);
		div.appendChild(b);
		expect(div.children).toEqual([a, b]);
		expect(a.parent).toBe(div);
		expect(a.nextSibling).toBe(b);
		expect(b.nextSibling).toBeNull();
		div.removeChild(a);
		expect(div.children).toEqual([b]);
		expect(a.parent).toBeNull();
		expect(b.nextSibling).toBeNull();
	});
	test("fragment inserts splice children in order", () => {
		const div = host.createElement("div") as unknown as SElement;
		const head = host.createText("h") as unknown as SText;
		const tail = host.createText("t") as unknown as SText;
		div.appendChild(head);
		div.appendChild(tail);
		const frag = host.createFragment() as unknown as SFrag;
		frag.appendChild(host.createText("x") as unknown as SText);
		frag.appendChild(host.createText("y") as unknown as SText);
		div.insertBefore(frag, tail);
		expect(serialize(div)).toBe("<div>hxyt</div>");
		expect(frag.children.length).toBe(0);
	});
	test("re-parenting a node detaches it first", () => {
		const a = host.createElement("a") as unknown as SElement;
		const b = host.createElement("b") as unknown as SElement;
		const n = host.createText("n") as unknown as SText;
		a.appendChild(n);
		b.appendChild(n);
		expect(a.children.length).toBe(0);
		expect(b.children).toEqual([n]);
		expect(n.parent).toBe(b);
	});
});

describe("serializer", () => {
	test("escapes text — <script> stays inert", () => {
		const div = host.createElement("div") as unknown as SElement;
		div.appendChild(host.createText("<script>alert(1)</script>") as unknown as SText);
		expect(serialize(div)).toBe("<div>&lt;script&gt;alert(1)&lt;/script&gt;</div>");
	});
	test("a fake marker inside text stays a text node", () => {
		const div = host.createElement("div") as unknown as SElement;
		div.appendChild(host.createText("<!--[c-->") as unknown as SText);
		const html = serialize(div);
		expect(html).toContain("&lt;!--[c--&gt;");
		expect(html).not.toContain("<!--[c-->");
	});
	test("comments serialize literally", () => {
		const div = host.createElement("div") as unknown as SElement;
		div.appendChild(host.createComment("[c") as unknown as SComment);
		div.appendChild(host.createText("x") as unknown as SText);
		div.appendChild(host.createComment("]") as unknown as SComment);
		expect(serialize(div)).toBe("<div><!--[c-->x<!--]--></div>");
	});
	test("attributes escape ampersand and quote", () => {
		const a = host.createElement("a") as unknown as SElement;
		a.setAttribute("href", "?x=1&y=2");
		a.setAttribute("title", 'say "hi"');
		expect(serialize(a)).toBe('<a href="?x=1&amp;y=2" title="say &quot;hi&quot;"></a>');
	});
	test("void elements close without a tag", () => {
		const input = host.createElement("input") as unknown as SElement;
		input.setAttribute("type", "checkbox");
		input.setAttribute("checked", "");
		expect(serialize(input)).toBe('<input type="checkbox" checked>');
	});
	test("boolean-style empty attribute serializes bare", () => {
		const input = host.createElement("input") as unknown as SElement;
		input.setAttribute("checked", "");
		expect(serialize(input)).toBe("<input checked>");
	});
});
