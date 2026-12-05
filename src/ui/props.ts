import { watch } from "@gjuoun/safe-ts";
import { defer } from "./defer.ts";

export function setProp(el: Element, key: string, value: unknown): void {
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
