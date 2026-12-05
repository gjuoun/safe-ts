import { watch } from "@gjuoun/safe-ts";
import { defer } from "./defer.ts";
import { currentHost, type Host } from "./host.ts";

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

export function setProp(el: Element, key: string, value: unknown, host?: Host): void {
	const h = host ?? currentHost();
	if (key.startsWith("use:")) {
		h.applyDirective(el, value);
		return;
	}
	if (key === "ref") {
		h.applyRef(el, value);
		return;
	}
	if (typeof value === "function") {
		if (key.length > 2 && key.startsWith("on")) {
			const type = key.slice(2).toLowerCase();
			const unbind = h.bindListener(el, type, value as EventListener);
			defer(unbind);
			return;
		}
		const read = value as () => unknown;
		const unsub = watch(
			() => read(),
			(next) => h.setProp(el, key, next),
		);
		defer(unsub);
		return;
	}
	h.setProp(el, key, value);
}
