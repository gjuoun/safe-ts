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
	for (const [key, value] of Object.entries(props)) {
		if (key === "children" || value === undefined || value === null) continue;
		setProp(el, key, value, host);
	}
	const { children } = props;
	bindChildren(el, children, host);
	return el;
}

function bindChildren(parent: Node, children: unknown, host?: Host): void {
	if (children === undefined || children === null || children === false) return;
	if (Array.isArray(children)) {
		for (const child of children) bindChildren(parent, child, host);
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
