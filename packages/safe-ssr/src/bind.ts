import { createDomHost } from "@gjuoun/safe-ui/host";
import { isOpenMarkerData, readMarker, skipToClose } from "@gjuoun/safe-ui/markers";
import type { SComment, SElement, SNode, SParent } from "./snode.ts";

export interface BindResult {
	readonly misses: number;
	readonly disposables: (() => void)[];
}

interface Ctx {
	doc: Document;
	misses: number;
	mismatch: (reason: string) => void;
	disposables: (() => void)[];
	dom: ReturnType<typeof createDomHost>;
}

export function bind(root: SParent, into: Node, mismatch?: (reason: string) => void): BindResult {
	const ctx: Ctx = {
		doc: into.ownerDocument ?? globalThis.document,
		misses: 0,
		mismatch: mismatch ?? (() => {}),
		disposables: [],
		dom: createDomHost(into.ownerDocument ?? globalThis.document),
	};
	bindChildren(root.children, into, into.firstChild, ctx);
	return { misses: ctx.misses, disposables: ctx.disposables };
}

function bindChildren(tokens: SNode[], parent: Node, cursor: Node | null, ctx: Ctx): Node | null {
	let i = 0;
	while (i < tokens.length) {
		const token = tokens[i] as SNode;
		if (isRegionOpen(token)) {
			const end = regionEnd(tokens, i);
			cursor = bindRegionSpan(tokens.slice(i, end + 1), token as SComment, parent, cursor, ctx);
			i = end + 1;
		} else {
			cursor = bindLeaf(token, parent, cursor, ctx);
			i += 1;
		}
	}
	return cursor;
}

const isRegionOpen = (node: SNode): boolean =>
	node.nodeType === 8 && isOpenMarkerData((node as SComment).data);

const isClose = (node: SNode): boolean => node.nodeType === 8 && (node as SComment).data === "]";

function regionEnd(tokens: SNode[], start: number): number {
	let depth = 0;
	for (let i = start + 1; i < tokens.length; i++) {
		const node = tokens[i] as SNode;
		if (isClose(node)) {
			if (depth === 0) return i;
			depth -= 1;
		} else if (isRegionOpen(node)) {
			depth += 1;
		}
	}
	return tokens.length - 1;
}

function bindRegionSpan(
	span: SNode[],
	open: SComment,
	parent: Node,
	cursor: Node | null,
	ctx: Ctx,
): Node | null {
	const real = cursor !== null && cursor.nodeType === 8 ? (cursor as Comment) : undefined;
	const tokenMarker = readMarker(open.data);
	const realMarker = real !== undefined ? readMarker(real.data) : undefined;
	const same =
		real !== undefined &&
		realMarker !== undefined &&
		tokenMarker !== undefined &&
		((tokenMarker.kind === "root" && realMarker.kind === "root") ||
			(tokenMarker.kind === "region" &&
				realMarker.kind === "region" &&
				realMarker.region === tokenMarker.region &&
				(tokenMarker.region === "m" || realMarker.payload === tokenMarker.payload)));
	const close = same ? (skipToClose(real as never) as unknown as Node | undefined) : undefined;
	if (!same || real === undefined || close === undefined) {
		ctx.misses += 1;
		ctx.mismatch(
			"region " +
				JSON.stringify(open.data) +
				" vs " +
				(real !== undefined ? JSON.stringify(real.data) : describeNode(cursor)),
		);
		if (real !== undefined && close !== undefined) {
			let node: Node | null = real.nextSibling;
			while (node !== null && node !== close) {
				const following = node.nextSibling;
				parent.removeChild(node);
				node = following;
			}
			parent.removeChild(real);
			parent.removeChild(close);
		}
		const frag = ctx.doc.createDocumentFragment();
		for (const token of span) frag.appendChild(materialize(token, ctx.doc));
		parent.insertBefore(frag, real ?? cursor);
		return real !== undefined ? null : cursor;
	}
	open.bound = real;
	const tail = span[span.length - 1] as SNode;
	if (isClose(tail)) tail.bound = close;
	bindChildren(span.slice(1, span.length - 1), parent, real.nextSibling, ctx);
	return close.nextSibling;
}

function bindLeaf(token: SNode, parent: Node, cursor: Node | null, ctx: Ctx): Node | null {
	if (cursor !== null && cursor.nodeType === token.nodeType) {
		if (token.nodeType === 1) {
			const el = cursor as Element;
			if (el.tagName.toLowerCase() === (token as SElement).tagName) {
				adoptElement(token as SElement, el, ctx);
				return cursor.nextSibling;
			}
		} else {
			token.bound = cursor;
			return cursor.nextSibling;
		}
	}
	ctx.misses += 1;
	ctx.mismatch(`expected ${describe(token)}, found ${describeNode(cursor)}`);
	const fresh = materialize(token, ctx.doc);
	parent.insertBefore(fresh, cursor);
	return cursor;
}

const describe = (token: SNode): string =>
	token.nodeType === 1
		? `<${(token as SElement).tagName}>`
		: token.nodeType === 8
			? `comment ${JSON.stringify((token as SComment).data)}`
			: "text";

const describeNode = (node: Node | null): string =>
	node === null
		? "end of children"
		: node.nodeType === 1
			? `<${(node as Element).tagName.toLowerCase()}>`
			: node.nodeType === 8
				? `comment ${JSON.stringify((node as Comment).data)}`
				: `text ${JSON.stringify((node as CharacterData).data.slice(0, 20))}`;

function adoptElement(token: SElement, el: Element, ctx: Ctx): void {
	token.bound = el;
	for (const [name, value] of token.peekAttrs() ?? []) {
		if (el.getAttribute(name) !== value) el.setAttribute(name, value);
	}
	for (const [key, accessor] of token.peekAccessorProps() ?? []) {
		ctx.disposables.push(ctx.dom.bindProp(el, key, accessor));
	}
	for (const [type, listener] of token.peekListeners() ?? []) el.addEventListener(type, listener);
	for (const arg of token.peekDirectives() ?? []) applyDirectiveOn(el, arg);
	for (const ref of token.peekRefs() ?? []) applyRefOn(el, ref);
	let leftover = bindChildren(token.children, el, el.firstChild, ctx);
	if (leftover !== null) {
		ctx.misses += 1;
		ctx.mismatch(`unconsumed server children under <${token.tagName}>`);
		while (leftover !== null) {
			const next: Node | null = leftover.nextSibling;
			el.removeChild(leftover);
			leftover = next;
		}
	}
}

function applyRefOn(el: Element, value: unknown): void {
	if (typeof value === "function") (value as (el: Element) => void)(el);
	else (value as { current?: Element }).current = el;
}

function applyDirectiveOn(el: Element, arg: unknown): void {
	if (Array.isArray(arg)) {
		const [fn, a] = arg as [(el: Element, arg: () => unknown) => void, unknown];
		fn(el, () => a);
		return;
	}
	(arg as (el: Element, arg: () => unknown) => void)(el, () => arg);
}

function materialize(token: SNode, doc: Document): Node {
	if (token.bound !== undefined) return token.bound;
	if (token.nodeType === 3) {
		const node = doc.createTextNode((token as SComment).data);
		token.bound = node;
		return node;
	}
	if (token.nodeType === 8) {
		const node = doc.createComment((token as SComment).data);
		token.bound = node;
		return node;
	}
	if (token.nodeType === 1) {
		const src = token as SElement;
		const el = doc.createElement(src.tagName);
		src.bound = el;
		for (const [name, value] of src.peekAttrs() ?? []) el.setAttribute(name, value);
		for (const [type, listener] of src.peekListeners() ?? []) el.addEventListener(type, listener);
		for (const arg of src.peekDirectives() ?? []) applyDirectiveOn(el, arg);
		for (const ref of src.peekRefs() ?? []) applyRefOn(el, ref);
		for (const child of src.children) el.appendChild(materialize(child, doc));
		return el;
	}
	const frag = doc.createDocumentFragment();
	for (const child of (token as SParent).children) {
		frag.appendChild(materialize(child, doc));
	}
	return frag;
}
