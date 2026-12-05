import { Outcome } from "../outcome.ts";
import { Scope } from "../scope.ts";
import { type Computed, type Signal, signal } from "../signal.ts";
import { currentScope, defer, popScope, pushScope } from "./defer.ts";
import { type ChildValue, insert, toNode } from "./insert.ts";

export type ItemValue = Node | string | number | null | undefined | false;

export interface MapArrayOptions {
	readonly fallback?: () => ChildValue;
}

interface Entry {
	readonly node: Node;
	readonly scope: Scope;
	readonly position: Signal<number>;
}

export type ListSource<T> = Signal<readonly T[]> | Computed<readonly T[]> | (() => readonly T[]);

export function mapArray<T>(
	list: ListSource<T>,
	mapFn: (item: T, index: () => number) => ItemValue,
	options?: MapArrayOptions,
): () => Node[] {
	const owner = currentScope();
	const entries = new Map<T, Entry>();
	let fallbackNode: Node | undefined;
	defer(() => {
		for (const entry of entries.values()) entry.scope.close(Outcome.interrupt());
		entries.clear();
	});
	const read = list as () => readonly T[];
	return () => {
		const items = read();
		const live = new Set(items);
		for (const [item, entry] of entries) {
			if (live.has(item)) continue;
			entries.delete(item);
			entry.scope.close(Outcome.interrupt());
		}
		const nodes: Node[] = [];
		let position = 0;
		for (const item of items) {
			let entry = entries.get(item);
			if (entry === undefined) {
				const scope = new Scope();
				const positionSignal = signal(position);
				pushScope(scope, owner);
				let node: Node;
				try {
					node = toNode(mapFn(item, () => positionSignal()));
				} finally {
					popScope();
				}
				entry = { node, scope, position: positionSignal };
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

export interface ForProps<T> {
	readonly each: ListSource<T>;
	readonly fallback?: () => ChildValue;
	readonly children: (item: T, index: () => number) => ItemValue;
}

export function For<T>(props: ForProps<T>): Node {
	const carrier = document.createDocumentFragment();
	insert(carrier, mapArray(props.each, props.children, { fallback: props.fallback }));
	return carrier;
}
