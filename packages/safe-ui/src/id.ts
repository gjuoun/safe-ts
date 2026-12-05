import type { Scope } from "@gjuoun/safe-ts/internal";
import { currentScope, parentScope } from "./defer.ts";

const counters = new WeakMap<Scope, number>();

let detached = 0;

export function uniqueId(): string {
	const top = currentScope();
	let scope = top;
	while (scope !== undefined) {
		const next = counters.get(scope);
		if (next !== undefined) {
			counters.set(scope, next + 1);
			return `safe-${next + 1}`;
		}
		scope = parentScope(scope);
	}
	if (top !== undefined) {
		counters.set(top, 1);
		return "safe-1";
	}
	detached += 1;
	return `safe-${detached}`;
}
