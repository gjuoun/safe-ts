import { SComment, SElement, SFrag, type SNode, SText } from "./snode.ts";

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

const escapeText = (text: string): string =>
	text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

const escapeAttr = (text: string): string =>
	text.replaceAll("&", "&amp;").replaceAll('"', "&quot;");

export function serialize(node: SNode): string {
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
	for (const [name, value] of el.attrs) {
		out += value === "" ? ` ${name}` : ` ${name}="${escapeAttr(value)}"`;
	}
	if (VOID.has(tag)) return `${out}>`;
	out += `>${serializeChildren(el)}`;
	return `${out}</${tag}>`;
}
