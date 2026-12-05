import { Outcome } from "@gjuoun/safe-ts";
import { Scope } from "@gjuoun/safe-ts/internal";
import { currentScope, defer, popScope, pushScope } from "./defer.ts";
import { type ChildValue, toNode } from "./insert.ts";

export interface MatchOptions {
	readonly when: () => boolean;
	readonly children: () => ChildValue;
}

export interface ShowOptions {
	readonly when: () => boolean;
	readonly children: () => ChildValue;
	readonly fallback?: () => ChildValue;
}

export interface SwitchOptions {
	readonly fallback?: () => ChildValue;
	readonly children: readonly MatchOptions[];
}

export function Match(options: MatchOptions): MatchOptions {
	return options;
}

interface Branch {
	readonly node: Node;
	readonly scope: Scope;
	readonly owner: MatchOptions;
}

function brancher(
	matches: readonly MatchOptions[],
	fallback: (() => ChildValue) | undefined,
): () => ChildValue {
	const owner = currentScope();
	let active: Branch | undefined;
	let fallbackNode: Node | undefined;
	const teardown = (): void => {
		if (active === undefined) return;
		active.scope.close(Outcome.interrupt());
		active = undefined;
	};
	defer(teardown);
	return () => {
		for (const match of matches) {
			if (!match.when()) continue;
			if (active !== undefined && active.owner === match) return active.node;
			teardown();
			const scope = new Scope();
			pushScope(scope, owner);
			let node: Node;
			try {
				node = toNode(match.children());
			} finally {
				popScope();
			}
			active = { node, scope, owner: match };
			return node;
		}
		teardown();
		if (fallback === undefined) return null;
		if (fallbackNode === undefined) fallbackNode = toNode(fallback());
		return fallbackNode;
	};
}

export function Show(options: ShowOptions): () => ChildValue {
	return brancher([{ when: options.when, children: options.children }], options.fallback);
}

export function Switch(options: SwitchOptions): () => ChildValue {
	return brancher(options.children, options.fallback);
}
