import { bindHost, scopedHost } from "./defer.ts";

export interface Host {
	readonly markers: boolean;
	readonly live: boolean;
	createElement(tag: string): Element;
	createText(data: string): Node;
	createComment(data: string): Comment;
	createFragment(): DocumentFragment;
	setProp(el: Element, key: string, value: unknown): void;
	bindListener(el: Element, type: string, listener: EventListener): () => void;
	applyRef(el: Element, value: unknown): void;
	applyDirective(el: Element, arg: unknown): void;
}

export { bindHost };

export function currentHost(): Host {
	return scopedHost() ?? lazyDomHost;
}

const lazyDomHost: Host = {
	markers: false,
	live: true,
	createElement: (tag) => globalThis.document.createElement(tag),
	createText: (data) => globalThis.document.createTextNode(data),
	createComment: (data) => globalThis.document.createComment(data),
	createFragment: () => globalThis.document.createDocumentFragment(),
	setProp: (el, key, value) => applyPropDom(el, key, value),
	bindListener: (el, type, listener) => {
		el.addEventListener(type, listener);
		return () => el.removeEventListener(type, listener);
	},
	applyRef: (el, value) => {
		if (typeof value === "function") (value as (el: Element) => void)(el);
		else (value as { current?: Element }).current = el;
	},
	applyDirective: (el, arg) => {
		if (Array.isArray(arg)) {
			const [fn, a] = arg as [(el: Element, arg: () => unknown) => void, unknown];
			fn(el, () => a);
			return;
		}
		(arg as (el: Element, arg: () => unknown) => void)(el, () => arg);
	},
};

function applyPropDom(el: Element, key: string, value: unknown): void {
	if (key === "class" || key === "className") {
		if (value === null || value === undefined || value === false) el.removeAttribute("class");
		else el.setAttribute("class", String(value));
		return;
	}
	if (key in el) {
		(el as unknown as Record<string, unknown>)[key] = value ?? null;
		return;
	}
	if (value === null || value === undefined || value === false) el.removeAttribute(key);
	else if (value === true) el.setAttribute(key, "");
	else el.setAttribute(key, String(value));
}

export function createDomHost(doc: Document): Host {
	return {
		markers: false,
		live: true,
		createElement: (tag) => doc.createElement(tag),
		createText: (data) => doc.createTextNode(data),
		createComment: (data) => doc.createComment(data),
		createFragment: () => doc.createDocumentFragment(),
		setProp: (el, key, value) => applyPropDom(el, key, value),
		bindListener: (el, type, listener) => {
			el.addEventListener(type, listener);
			return () => el.removeEventListener(type, listener);
		},
		applyRef: (el, value) => {
			if (typeof value === "function") (value as (el: Element) => void)(el);
			else (value as { current?: Element }).current = el;
		},
		applyDirective: (el, arg) => {
			if (Array.isArray(arg)) {
				const [fn, a] = arg as [(el: Element, arg: () => unknown) => void, unknown];
				fn(el, () => a);
				return;
			}
			(arg as (el: Element, arg: () => unknown) => void)(el, () => arg);
		},
	};
}
