import { type Mount, Outcome, Safe, task, watch } from "@gjuoun/safe-ts";
import { deriveCtx, exec, isThenable, Scope } from "@gjuoun/safe-ts/internal";
import {
	currentDefectHandler,
	currentScope,
	defer,
	fallbackDefectReport,
	popScope,
	pushScope,
} from "./defer.ts";

export type ChildValue = Node | string | number | null | undefined | false | readonly ChildValue[];

export type Child =
	| ChildValue
	| (() => ChildValue)
	| (ChildValue | (() => ChildValue))[]
	| Safe<ChildValue, never>;

export interface OptionalSlots {
	readonly onSuspense?: () => ChildValue;
	readonly onDie?: (defect: unknown) => ChildValue;
}

export interface RequiredSlots<E> extends OptionalSlots {
	readonly onFail: (error: E) => ChildValue;
}

export type SlotProps<E> = [E] extends [never] ? OptionalSlots : RequiredSlots<E>;

interface LooseSlots<E> {
	onSuspense?: () => ChildValue;
	onFail?: (error: E) => ChildValue;
	onDie?: (defect: unknown) => ChildValue;
}

export const isNode = (child: ChildValue): child is Node =>
	typeof child === "object" && child !== null && "nodeType" in child;

export function toNode(child: ChildValue): Node {
	if (isNode(child)) return child;
	if (child === null || child === undefined || child === false) return document.createComment("");
	if (typeof child === "string" || typeof child === "number") {
		return document.createTextNode(String(child));
	}
	const fragment = document.createDocumentFragment();
	for (const item of child) fragment.appendChild(toNode(item));
	return fragment;
}

export function insert(parent: Node, child: Child, marker?: Node): void {
	if (child instanceof Safe) {
		place(parent, materialize(child), marker);
		return;
	}
	if (typeof child === "function") {
		const read = child as () => ChildValue;
		const start = document.createComment("");
		const end = document.createComment("");
		place(parent, start, marker);
		place(parent, end, marker);
		const placed: Node[] = [];
		const unsub = watch(
			() => read(),
			(next) => {
				const anchor = end.parentNode;
				if (anchor === null) return;
				if (Array.isArray(next) && next.every(isNode)) {
					reconcileRegion(anchor, start, end, placed, next as Node[]);
					return;
				}
				clearRegion(anchor, start, end);
				placed.length = 0;
				if (Array.isArray(next)) {
					for (const item of next) anchor.insertBefore(toNode(item), end);
				} else {
					anchor.insertBefore(toNode(next), end);
				}
			},
		);
		defer(unsub);
		return;
	}
	if (Array.isArray(child)) {
		for (const item of child) insert(parent, item, marker);
		return;
	}
	place(parent, toNode(child as ChildValue), marker);
}

function place(parent: Node, node: Node, marker: Node | undefined): void {
	if (marker === undefined) parent.appendChild(node);
	else parent.insertBefore(node, marker);
}

function clearRegion(parent: Node, start: Node, end: Node): void {
	let current = start.nextSibling;
	while (current !== null && current !== end) {
		const following = current.nextSibling;
		parent.removeChild(current);
		current = following;
	}
}

function reconcileRegion(parent: Node, start: Node, end: Node, placed: Node[], next: Node[]): void {
	const keep = new Set(next);
	for (const node of placed) {
		if (!keep.has(node)) parent.removeChild(node);
	}
	let cursor = start.nextSibling;
	for (const node of next) {
		if (cursor === node) {
			cursor = cursor.nextSibling;
			continue;
		}
		parent.insertBefore(node, cursor ?? end);
	}
	while (cursor !== null && cursor !== end) {
		const following = cursor.nextSibling;
		parent.removeChild(cursor);
		cursor = following;
	}
	placed.length = 0;
	placed.push(...next);
}

type Arm = { scope: Scope | undefined };

function scopedChild<A, E>(child: Safe<A, E>, arm: Arm, owner: Scope | undefined): Safe<A, E> {
	return new Safe<A, E>((ctx) => {
		const previous = arm.scope;
		arm.scope = undefined;
		if (previous !== undefined) previous.close(Outcome.interrupt());
		const scope = new Scope();
		pushScope(scope, owner);
		let exit: Outcome<A, E> | Promise<Outcome<A, E>>;
		try {
			exit = exec(child, deriveCtx(ctx, scope));
		} finally {
			popScope();
		}
		const finish = (outcome: Outcome<A, E>): Outcome<A, E> | Promise<Outcome<A, E>> => {
			if (outcome._tag === "success") {
				arm.scope = scope;
				return outcome;
			}
			return scope.close(outcome);
		};
		return isThenable(exit) ? exit.then(finish) : finish(exit);
	});
}

export function materialize<A extends ChildValue>(child: Safe<A, never>): Node;
export function materialize<A extends ChildValue, E>(child: Safe<A, E>, slots: SlotProps<E>): Node;
export function materialize<A extends ChildValue, E>(
	child: Safe<A, E>,
	slots?: LooseSlots<E>,
): Node {
	const report = currentDefectHandler() ?? fallbackDefectReport;
	const owner = currentScope();
	const arm: Arm = { scope: undefined };
	const mount = task(() => scopedChild(child, arm, owner));
	const start = document.createComment("");
	const end = document.createComment("");
	const region = document.createDocumentFragment();
	region.append(start, end);
	const unsub = watch(
		() => renderMount(mount(), slots, report),
		(next) => {
			const anchor = start.parentNode;
			if (anchor !== null) {
				let current = start.nextSibling;
				while (current !== null && current !== end) {
					const following = current.nextSibling;
					anchor.removeChild(current);
					current = following;
				}
			}
			const target = end.parentNode;
			if (target !== null) target.insertBefore(toNode(next), end);
		},
	);
	defer(() => {
		unsub();
		if (arm.scope !== undefined) arm.scope.close(Outcome.interrupt());
	});
	return region;
}

function renderMount<A extends ChildValue, E>(
	mount: Mount<A, E>,
	slots: LooseSlots<E> | undefined,
	report: (defect: unknown) => void,
): ChildValue {
	switch (mount._tag) {
		case "initial":
		case "pending":
			return slots?.onSuspense?.() ?? null;
		case "success":
			return mount.value;
		case "fail":
			if (slots?.onFail === undefined) {
				report(mount.error);
				return null;
			}
			return slots.onFail(mount.error);
		case "interrupt":
			return null;
		case "die":
			report(mount.defect);
			return slots?.onDie?.(mount.defect) ?? null;
	}
}
