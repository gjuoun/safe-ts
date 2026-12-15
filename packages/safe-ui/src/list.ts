import { Outcome } from "@gjuoun/safe-ts";
import { type Ctx, closeCtx, newCtx } from "@gjuoun/safe-ts/internal";
import { currentCtx, defer, popCtx, pushCtx } from "./defer.ts";
import { currentHost } from "./host.ts";
import { type ChildValue, insert, toNode } from "./insert.ts";
import { type Computed, type Signal, signal } from "./signal.ts";

export type ItemValue = Node | string | number | null | undefined | false;

export interface MapArrayOptions {
	readonly fallback?: () => ChildValue;
}

interface Entry {
	readonly node: Node;
	readonly ctx: Ctx;
	readonly position: Signal<number>;
}

interface IndexEntry<T> {
	readonly node: Node;
	readonly ctx: Ctx;
	readonly item: Signal<T>;
}

export type ListSource<T> = Signal<readonly T[]> | Computed<readonly T[]> | (() => readonly T[]);

export function mapArray<T>(
	list: ListSource<T>,
	mapFn: (item: T, index: () => number) => ItemValue,
	options?: MapArrayOptions,
): () => Node[] {
	const owner = currentCtx();
	const entries = new Map<T, Entry>();
	let fallbackNode: Node | undefined;
	defer(() => {
		for (const entry of entries.values()) closeCtx(entry.ctx, Outcome.interrupt());
		entries.clear();
	});
	const read = list as () => readonly T[];
	return () => {
		const items = read();
		const live = new Set(items);
		for (const [item, entry] of entries) {
			if (live.has(item)) continue;
			entries.delete(item);
			closeCtx(entry.ctx, Outcome.interrupt());
		}
		const nodes: Node[] = [];
		let position = 0;
		for (const item of items) {
			let entry = entries.get(item);
			if (entry === undefined) {
				const itemCtx = newCtx();
				const positionSignal = signal(position);
				pushCtx(itemCtx, owner);
				let node: Node;
				try {
					node = toNode(mapFn(item, () => positionSignal()));
				} finally {
					popCtx();
				}
				entry = { node, ctx: itemCtx, position: positionSignal };
				entries.set(item, entry);
			} else if (entry.position.peek() !== position) {
				entry.position(position);
			}
			nodes.push(entry.node);
			position++;
		}
		if (nodes.length === 0 && options?.fallback !== undefined) {
			if (fallbackNode === undefined) fallbackNode = toNode(options.fallback());
			nodes.push(fallbackNode);
		}
		return nodes;
	};
}

export function indexArray<T>(
	list: ListSource<T>,
	mapFn: (item: () => T, index: number) => ItemValue,
	options?: MapArrayOptions,
): () => Node[] {
	const owner = currentCtx();
	const entries: IndexEntry<T>[] = [];
	let fallbackNode: Node | undefined;
	defer(() => {
		for (const entry of entries) closeCtx(entry.ctx, Outcome.interrupt());
		entries.length = 0;
	});
	const read = list as () => readonly T[];
	return () => {
		const items = read();
		while (entries.length > items.length) {
			const dropped = entries.pop();
			if (dropped !== undefined) closeCtx(dropped.ctx, Outcome.interrupt());
		}
		const nodes: Node[] = [];
		for (const [position, item] of items.entries()) {
			let entry = entries[position];
			if (entry === undefined) {
				const itemCtx = newCtx();
				const itemSignal = signal(item);
				pushCtx(itemCtx, owner);
				let node: Node;
				try {
					node = toNode(mapFn(() => itemSignal(), position));
				} finally {
					popCtx();
				}
				entry = { node, ctx: itemCtx, item: itemSignal };
				entries.push(entry);
			} else {
				entry.item(item);
			}
			nodes.push(entry.node);
		}
		if (nodes.length === 0 && options?.fallback !== undefined) {
			if (fallbackNode === undefined) fallbackNode = toNode(options.fallback());
			nodes.push(fallbackNode);
		}
		return nodes;
	};
}

export interface IndexProps<T> {
	readonly each: ListSource<T>;
	readonly fallback?: () => ChildValue;
	readonly children: (item: () => T, index: number) => ItemValue;
}

export function Index<T>(props: IndexProps<T>): Node {
	const host = currentHost();
	const thunk = (): DocumentFragment => {
		const carrier = host.createFragment();
		insert(
			carrier,
			indexArray(props.each, props.children, { fallback: props.fallback }),
			undefined,
			host,
		);
		return carrier;
	};
	return thunk as unknown as Node;
}

export interface ForProps<T> {
	readonly each: ListSource<T>;
	readonly fallback?: () => ChildValue;
	readonly children: (item: T, index: () => number) => ItemValue;
}

export function For<T>(props: ForProps<T>): Node {
	const host = currentHost();
	const thunk = (): DocumentFragment => {
		const carrier = host.createFragment();
		insert(
			carrier,
			mapArray(props.each, props.children, { fallback: props.fallback }),
			undefined,
			host,
		);
		return carrier;
	};
	return thunk as unknown as Node;
}
