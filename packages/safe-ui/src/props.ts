import { watch } from "@gjuoun/safe-ts";
import { defer } from "./defer.ts";

export function splitProps<P extends Record<string, unknown>>(
	props: P,
	...keys: (keyof P & string)[]
): [Partial<P>, Partial<P>] {
	const picked: Partial<P> = {};
	const rest: Partial<P> = {};
	for (const key of Object.keys(props) as (keyof P & string)[]) {
		const value = props[key];
		if (keys.includes(key)) {
			picked[key] = (typeof value === "function" ? value : () => value) as P[keyof P & string];
		} else {
			rest[key] = value;
		}
	}
	return [picked, rest];
}

export type UseDirectiveArg<A = unknown> = [(el: Element, arg: () => A) => void, A];

export function setProp(el: Element, key: string, value: unknown): void {
	if (key.startsWith("use:")) {
		if (Array.isArray(value)) {
			const [fn, arg] = value as UseDirectiveArg;
			fn(el, () => arg);
			return;
		}
		(value as (el: Element, arg: () => unknown) => void)(el, () => value);
		return;
	}
	if (key === "ref") {
		if (typeof value === "function") {
			(value as (el: Element) => void)(el);
			return;
		}
		(value as { current?: Element }).current = el;
		return;
	}
	if (typeof value === "function") {
		if (key.length > 2 && key.startsWith("on")) {
			const type = key.slice(2).toLowerCase();
			const listener = value as EventListener;
			el.addEventListener(type, listener);
			defer(() => el.removeEventListener(type, listener));
			return;
		}
		const read = value as () => unknown;
		const unsub = watch(
			() => read(),
			(next) => applyProp(el, key, next),
		);
		defer(unsub);
		return;
	}
	applyProp(el, key, value);
}

function applyProp(el: Element, key: string, value: unknown): void {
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
