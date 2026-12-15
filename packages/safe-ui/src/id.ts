import type { Ctx } from "@gjuoun/safe-ts/internal";
import { currentCtx, parentCtx } from "./defer.ts";

const counters = new WeakMap<Ctx, number>();

let detached = 0;

export function uniqueId(): string {
	const top = currentCtx();
	let ctx = top;
	while (ctx !== undefined) {
		const next = counters.get(ctx);
		if (next !== undefined) {
			counters.set(ctx, next + 1);
			return `safe-${next + 1}`;
		}
		ctx = parentCtx(ctx);
	}
	if (top !== undefined) {
		counters.set(top, 1);
		return "safe-1";
	}
	detached += 1;
	return `safe-${detached}`;
}
