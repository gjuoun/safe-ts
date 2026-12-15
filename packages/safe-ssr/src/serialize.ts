import { SComment, SElement, SFrag, type SNode, SRawText, SText } from "./snode.ts";

const VOID = new Set([
	"area",
	"base",
	"br",
	"col",
	"embed",
	"hr",
	"img",
	"input",
	"link",
	"meta",
	"param",
	"source",
	"track",
	"wbr",
]);

function escapeText(text: string): string {
	let start = -1;
	let out = "";
	for (let i = 0; i < text.length; i++) {
		const c = text.charCodeAt(i);
		if (c === 38 || c === 60 || c === 62) {
			if (start === -1) start = 0;
			out += text.slice(start, i) + (c === 38 ? "&amp;" : c === 60 ? "&lt;" : "&gt;");
			start = i + 1;
		}
	}
	if (start === -1) return text;
	return out + text.slice(start);
}

function escapeAttr(text: string): string {
	let start = -1;
	let out = "";
	for (let i = 0; i < text.length; i++) {
		const c = text.charCodeAt(i);
		if (c === 38 || c === 34) {
			if (start === -1) start = 0;
			out += text.slice(start, i) + (c === 38 ? "&amp;" : "&quot;");
			start = i + 1;
		}
	}
	if (start === -1) return text;
	return out + text.slice(start);
}

export function serialize(node: SNode): string {
	if (node instanceof SRawText) return node.__rawHtml;
	if (node instanceof SText) return escapeText(node.data);
	if (node instanceof SComment) return `<!--${node.data}-->`;
	if (node instanceof SElement) return serializeElement(node);
	if (node instanceof SFrag) return serializeChildren(node);
	return "";
}

export function serializeChildren(parent: { children: SNode[] }): string {
	let out = "";
	for (const child of parent.children) out += serialize(child);
	return out;
}

function serializeElement(el: SElement): string {
	const tag = el.tagName;
	let out = `<${tag}`;
	const attrs = el.peekAttrs();
	if (attrs !== undefined) {
		for (const [name, value] of attrs) {
			out += value === "" ? ` ${name}` : ` ${name}="${escapeAttr(value)}"`;
		}
	}
	if (VOID.has(tag)) return `${out}>`;
	out += `>${serializeChildren(el)}`;
	return `${out}</${tag}>`;
}
