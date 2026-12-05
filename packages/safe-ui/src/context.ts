import type { Scope } from "@gjuoun/safe-ts/internal";
import { currentScope, parentScope } from "./defer.ts";

export interface ContextKey<T> {
	readonly key: string | symbol;
	readonly _type?: T;
}

export function contextKey<T>(key?: string | symbol): ContextKey<T> {
	return { key: key ?? Symbol("safe-ui.context"), _type: undefined };
}

const registries = new WeakMap<Scope, Map<unknown, unknown>>();

const idOf = (key: ContextKey<unknown> | string | symbol): string | symbol =>
	typeof key === "object" ? key.key : key;

export function provide<T>(key: ContextKey<T>, value: T): void;
export function provide(key: string | symbol, value: unknown): void;
export function provide(key: ContextKey<unknown> | string | symbol, value: unknown): void {
	const scope = currentScope();
	if (scope === undefined) throw new Error("safe-ts ui: provide requires an ambient scope");
	let map = registries.get(scope);
	if (map === undefined) {
		map = new Map();
		registries.set(scope, map);
	}
	map.set(idOf(key), value);
}

export function use<T>(key: ContextKey<T>): T;
export function use(key: string | symbol): unknown;
export function use(key: ContextKey<unknown> | string | symbol): unknown {
	const id = idOf(key);
	let scope = currentScope();
	if (scope === undefined) throw new Error("safe-ts ui: use requires an ambient scope");
	while (scope !== undefined) {
		const found = registries.get(scope)?.get(id);
		if (found !== undefined) return found;
		scope = parentScope(scope);
	}
	throw new Error(`safe-ts ui: no provider for context ${String(id)}`);
}
