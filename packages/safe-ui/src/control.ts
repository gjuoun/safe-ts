import { Outcome } from "@gjuoun/safe-ts";
import { type Ctx, closeCtx, newCtx } from "@gjuoun/safe-ts/internal";
import { currentCtx, defer, popCtx, pushCtx } from "./defer.ts";
import { currentHost } from "./host.ts";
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
	readonly ctx: Ctx;
	readonly owner: MatchOptions;
	readonly key: number;
}

function brancher(
	matches: readonly MatchOptions[],
	fallback: (() => ChildValue) | undefined,
): () => ChildValue {
	const owner = currentCtx();
	const host = currentHost();
	let active: Branch | undefined;
	let fallbackNode: Node | undefined;
	const teardown = (): void => {
		if (active === undefined) return;
		closeCtx(active.ctx, Outcome.interrupt());
		active = undefined;
	};
	defer(teardown);
	const render = (key: number, node: () => Node): ChildValue => {
		const open = host.createComment(`[b${String(key)}`);
		const built = node();
		const close = host.createComment("]");
		return [open, built, close];
	};
	return () => {
		for (const [index, match] of matches.entries()) {
			if (!match.when()) continue;
			if (active !== undefined && active.owner === match && active.key === index) {
				return active.node;
			}
			teardown();
			return render(index, () => {
				const branchCtx = newCtx();
				pushCtx(branchCtx, owner);
				let node: Node;
				try {
					node = toNode(match.children(), host);
				} finally {
					popCtx();
				}
				active = { node, ctx: branchCtx, owner: match, key: index };
				return node;
			});
		}
		teardown();
		if (fallback === undefined) return null;
		if (fallbackNode === undefined) {
			return render(-1, () => {
				fallbackNode = toNode(fallback(), host);
				return fallbackNode;
			});
		}
		return render(-1, () => fallbackNode ?? toNode(null, host));
	};
}

export function Show(options: ShowOptions): () => ChildValue {
	return brancher([{ when: options.when, children: options.children }], options.fallback);
}

export function Switch(options: SwitchOptions): () => ChildValue {
	return brancher(options.children, options.fallback);
}
