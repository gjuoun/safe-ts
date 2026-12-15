import type { Ctx } from "@gjuoun/safe-ts/internal";
import { currentCtx, parentCtx } from "./defer.ts";

const sets = new WeakMap<Ctx, Set<Promise<unknown>>>();

export function bindPending(set: Set<Promise<unknown>>, ctx: Ctx): void {
	sets.set(ctx, set);
}

export function pendingSet(ctx?: Ctx): Set<Promise<unknown>> | undefined {
	let current = ctx ?? currentCtx();
	while (current !== undefined) {
		const set = sets.get(current);
		if (set !== undefined) return set;
		current = parentCtx(current);
	}
	return undefined;
}
