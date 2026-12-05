import type { Scope } from "@gjuoun/safe-ts/internal";
import { currentScope, parentScope } from "./defer.ts";

const sets = new WeakMap<Scope, Set<Promise<unknown>>>();

export function bindPending(set: Set<Promise<unknown>>, scope: Scope): void {
	sets.set(scope, set);
}

export function pendingSet(scope?: Scope): Set<Promise<unknown>> | undefined {
	let s = scope ?? currentScope();
	while (s !== undefined) {
		const set = sets.get(s);
		if (set !== undefined) return set;
		s = parentScope(s);
	}
	return undefined;
}
