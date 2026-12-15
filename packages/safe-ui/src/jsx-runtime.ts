import { Safe } from "@gjuoun/safe-ts";
import { currentHost, type Host } from "./host.ts";
import { type Child, type ChildValue, insert, materialize, type SlotProps } from "./insert.ts";
import { setProp } from "./props.ts";

export const Fragment = Symbol("safe-ui.Fragment");

function renderJsx(tag: unknown, props: Record<string, unknown>): Node {
	if (typeof tag === "string") return buildElement(tag, props);
	if (tag === Fragment) {
		const fragment = currentHost().createFragment();
		const { children } = props;
		bindChildren(fragment, children);
		return fragment;
	}
	if (typeof tag === "function") {
		const { onSuspense, onFail, onDie, ...rest } = props;
		const result = (tag as (props: Record<string, unknown>) => unknown)(rest);
		if (result instanceof Safe) {
			return materialize(
				result as Safe<ChildValue, never>,
				{ onSuspense, onFail, onDie } as SlotProps<never>,
			);
		}
		return result as Node;
	}
	throw new TypeError("safe-ui: jsx tag must be a string, Fragment, or component function");
}

function buildElement(tag: string, props: Record<string, unknown>): Node {
	const host = currentHost();
	const el = host.createElement(tag);
	for (const key in props) {
		if (key === "children") continue;
		if (!Object.hasOwn(props, key)) continue;
		const value = props[key];
		if (value === undefined || value === null) continue;
		setProp(el, key, value, host);
	}
	const { children } = props;
	bindChildren(el, children, host);
	return el;
}

function bindChildren(parent: Node, children: unknown, host?: Host): void {
	if (children === undefined || children === null || children === false) return;
	if (Array.isArray(children)) {
		for (const child of children) {
			if (Array.isArray(child)) bindChildren(parent, child, host);
			else if (child !== undefined && child !== null && child !== false)
				insert(parent, child as Child, undefined, host);
		}
		return;
	}
	insert(parent, children as Child, undefined, host);
}

export function jsx(tag: string, props: Record<string, unknown>): Node;
export function jsx(tag: typeof Fragment, props: { children?: Child }): Node;
export function jsx<P>(
	tag: (props: P) => Safe<ChildValue, unknown> | Node | Child | (() => ChildValue),
	props: P,
): Node;
export function jsx(tag: unknown, props: unknown): Node {
	return renderJsx(tag, props as Record<string, unknown>);
}

export const jsxs = jsx;

export function jsxDEV(tag: unknown, props: unknown): Node {
	return renderJsx(tag, props as Record<string, unknown>);
}

export namespace JSX {
	export type Element = Node;
	export interface ElementChildrenAttribute {
		children: unknown;
	}
	export interface IntrinsicElements {
		[tag: string]: Record<string, unknown>;
	}
}

function tplHoleToString(hole: unknown): string | null {
	if (typeof hole === "string" || typeof hole === "number") return escapeTplText(String(hole));
	if (Array.isArray(hole)) {
		let out = "";
		for (const item of hole) {
			const part = tplHoleToString(item);
			if (part === null) return null;
			out += part;
		}
		return out;
	}
	if (hole !== null && typeof hole === "object" && "__rawHtml" in hole)
		return (hole as { __rawHtml: string }).__rawHtml;
	return null;
}

function escapeTplText(text: string): string {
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

export function __jsxTpl(
	tag: string,
	openHtml: string,
	closeHtml: string,
	texts: string[],
	holes: unknown[],
	attrs: [string, string][] | null,
): Node {
	const host = currentHost();
	if (host.rawText === true && host.createRawText !== undefined) {
		let html = openHtml + (texts[0] ?? "");
		for (let i = 0; i < holes.length; i++) {
			const hole = holes[i];
			if (Array.isArray(hole)) {
				let failed = false;
				for (const item of hole) {
					const part = tplHoleToString(item);
					if (part === null) {
						failed = true;
						break;
					}
					html += part;
				}
				if (failed) return buildTplDom(tag, texts, holes, attrs, host);
			} else {
				const part = tplHoleToString(hole);
				if (part === null) return buildTplDom(tag, texts, holes, attrs, host);
				html += part;
			}
			html += texts[i + 1] ?? "";
		}
		return host.createRawText(html + closeHtml);
	}
	return buildTplDom(tag, texts, holes, attrs, host);
}

function buildTplDom(
	tag: string,
	texts: string[],
	holes: unknown[],
	attrs: [string, string][] | null,
	host: Host,
): Node {
	const el = host.createElement(tag);
	if (attrs !== null) {
		for (const [key, value] of attrs) setProp(el, key, value, host);
	}
	const first = texts[0] ?? "";
	if (first !== "") insert(el, first, undefined, host);
	for (let i = 0; i < holes.length; i++) {
		insert(el, holes[i] as Child, undefined, host);
		const next = texts[i + 1] ?? "";
		if (next !== "") insert(el, next, undefined, host);
	}
	return el;
}
