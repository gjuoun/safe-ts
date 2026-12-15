import type { Ctx } from "@gjuoun/safe-ts/internal";
import { currentCtx, parentCtx } from "./defer.ts";

export interface ContextKey<T> {
	readonly key: string | symbol;
	readonly _type?: T;
}

export function contextKey<T>(key?: string | symbol): ContextKey<T> {
	return { key: key ?? Symbol("safe-ui.context"), _type: undefined };
}

const registries = new WeakMap<Ctx, Map<unknown, unknown>>();

const idOf = (key: ContextKey<unknown> | string | symbol): string | symbol =>
	typeof key === "object" ? key.key : key;

export function provide<T>(key: ContextKey<T>, value: T): void;
export function provide(key: string | symbol, value: unknown): void;
export function provide(key: ContextKey<unknown> | string | symbol, value: unknown): void {
	const ctx = currentCtx();
	if (ctx === undefined) throw new Error("safe-ts ui: provide requires an ambient ctx");
	let map = registries.get(ctx);
	if (map === undefined) {
		map = new Map();
		registries.set(ctx, map);
	}
	map.set(idOf(key), value);
}

export function use<T>(key: ContextKey<T>): T;
export function use(key: string | symbol): unknown;
export function use(key: ContextKey<unknown> | string | symbol): unknown {
	const id = idOf(key);
	let ctx = currentCtx();
	if (ctx === undefined) throw new Error("safe-ts ui: use requires an ambient ctx");
	while (ctx !== undefined) {
		const found = registries.get(ctx)?.get(id);
		if (found !== undefined) return found;
		ctx = parentCtx(ctx);
	}
	throw new Error(`safe-ts ui: no provider for context ${String(id)}`);
}
