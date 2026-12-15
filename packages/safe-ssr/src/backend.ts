import type { Host } from "@gjuoun/safe-ui/host";
import { SComment, SElement, SFrag, SRawText, SText } from "./snode.ts";

const serializeStyle = (style: Record<string, unknown>): string => {
	let out = "";
	for (const [prop, value] of Object.entries(style)) {
		if (value === undefined || value === null) continue;
		const name = prop.startsWith("--")
			? prop
			: prop.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
		out += `${name}:${value};`;
	}
	return out;
};

const applyProp = (el: SElement, key: string, value: unknown): void => {
	if (key === "class" || key === "className") {
		if (value === null || value === undefined || value === false) el.removeAttribute("class");
		else el.setAttribute("class", String(value));
		return;
	}
	if (key === "style" && typeof value === "object" && value !== null) {
		const style = serializeStyle(value as Record<string, unknown>);
		if (style === "") el.removeAttribute("style");
		else el.setAttribute("style", style);
		return;
	}
	if (value === null || value === undefined || value === false) el.removeAttribute(key);
	else if (value === true) el.setAttribute(key, "");
	else el.setAttribute(key, String(value));
};

export function createStringHost(): Host {
	return {
		markers: true,
		live: false,
		createElement: (tag: string) => new SElement(tag) as unknown as Element,
		createText: (data: string) => new SText(data) as unknown as Node,
		createComment: (data: string) => new SComment(data) as unknown as Comment,
		createFragment: () => new SFrag() as unknown as DocumentFragment,
		setProp: (el, key, value) => applyProp(el as unknown as SElement, key, value),
		bindProp: (el, key, accessor) => {
			const sel = el as unknown as SElement;
			applyProp(sel, key, (accessor as () => unknown)());
			const entry: [string, () => unknown] = [key, accessor as () => unknown];
			sel.accessorProps.push(entry);
			return () => {
				const index = sel.accessorProps.indexOf(entry);
				if (index !== -1) sel.accessorProps.splice(index, 1);
			};
		},
		bindListener: (el, type, listener) => {
			const sel = el as unknown as SElement;
			sel.listeners.push([type, listener]);
			return () => sel.removeEventListener(type, listener);
		},
		applyRef: (el, value) => {
			(el as unknown as SElement).refs.push(value);
		},
		applyDirective: (el, arg) => {
			(el as unknown as SElement).directives.push(arg);
		},
	};
}

export function createServerStringHost(): Host {
	return {
		...createStringHost(),
		rawText: true,
		createRawText: (data: string) => new SRawText(data) as unknown as Node,
	};
}
