import { Outcome, Safe } from "@gjuoun/safe-ts";
import { type Ctx, closeCtx, deriveCtx, exec, isThenable } from "@gjuoun/safe-ts/internal";
import {
	currentCtx,
	currentDefectHandler,
	defer,
	fallbackDefectReport,
	popCtx,
	pushCtx,
} from "./defer.ts";
import { bindHost, currentHost, type Host } from "./host.ts";
import { pendingSet } from "./pending.ts";
import { type Mount, task, watch } from "./signal.ts";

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

const unwrap = (node: Node): Node => (node as { bound?: Node }).bound ?? node;

export type RegionKind = "c" | "m" | "b" | "l" | "i";

const regionData = (_host: Host, kind: RegionKind, payload?: string): string =>
	`[${kind}${payload ?? ""}`;

const closeData = (_host: Host): string => "]";

const slotByte = (mount: Mount<unknown, unknown>): string => {
	switch (mount._tag) {
		case "initial":
		case "pending":
			return "p";
		case "success":
			return "k";
		case "fail":
			return "f";
		case "interrupt":
			return "i";
		case "die":
			return "d";
	}
};

export function toNode(child: ChildValue, host?: Host): Node {
	const h = host ?? currentHost();
	if (typeof child === "string" || typeof child === "number") {
		return h.createText(String(child));
	}
	if (child === null || child === undefined || child === false) return h.createComment("");
	if (isNode(child)) return child;
	const fragment = h.createFragment();
	for (const item of child) fragment.appendChild(toNode(item, h));
	return fragment;
}

export function insert(parent: Node, child: Child, marker?: Node, host?: Host): void {
	const h = host ?? currentHost();
	if (typeof child !== "function" && !Array.isArray(child) && child instanceof Safe) {
		place(parent, materialize(child, undefined, h), marker);
		return;
	}
	if (typeof child === "function") {
		const read = child as () => ChildValue;
		if (h.live && !h.markers) {
			const placeholder = unwrap(h.createText(""));
			place(parent, placeholder, marker);
			let placed: Node[] = [placeholder];
			const unsub = watch(read, (next) => {
				const first = placed[0];
				const anchor = first?.parentNode ?? unwrap(parent);
				const last = placed[placed.length - 1];
				let ref: Node | null = last ? last.nextSibling : null;
				if (ref !== null && ref.parentNode !== anchor) ref = null;
				if (typeof next === "string" || typeof next === "number") {
					if (placed.length === 1 && first !== undefined && "data" in first) {
						(first as { data: string }).data = String(next);
						return;
					}
					for (const n of placed) if (n.parentNode === anchor) anchor.removeChild(n);
					const t = unwrap(h.createText(String(next)));
					if (ref === null) anchor.appendChild(t);
					else anchor.insertBefore(t, ref);
					placed = [t];
					return;
				}
				for (const n of placed) if (n.parentNode === anchor) anchor.removeChild(n);
				placed = [];
				const insertNode = (node: Node): void => {
					const raw = unwrap(node);
					const kids = raw.nodeType === 11 ? (Array.from(raw.childNodes) as Node[]) : [raw];
					if (ref === null) anchor.appendChild(raw);
					else anchor.insertBefore(raw, ref);
					placed.push(...kids);
				};
				if (Array.isArray(next)) {
					for (const item of next) insertNode(toNode(item, h));
				} else {
					insertNode(toNode(next, h));
				}
			});
			defer(unsub);
			return;
		}
		const start = h.createComment(regionData(h, "c"));
		const end = h.createComment(closeData(h));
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
					for (const item of next) anchor.insertBefore(unwrap(toNode(item, h)), unwrap(end));
				} else {
					anchor.insertBefore(unwrap(toNode(next, h)), unwrap(end));
				}
			},
		);
		defer(unsub);
		return;
	}
	if (Array.isArray(child)) {
		for (const item of child) insert(parent, item, marker, h);
		return;
	}
	place(parent, toNode(child as ChildValue, h), marker);
}

function place(parent: Node, node: Node, marker: Node | undefined): void {
	if (marker === undefined) parent.appendChild(node);
	else parent.insertBefore(node, marker);
}

function clearRegion(parent: Node, start: Node, end: Node): void {
	const endNode = unwrap(end);
	let current = start.nextSibling;
	while (current !== null && current !== endNode) {
		const following = current.nextSibling;
		parent.removeChild(current);
		current = following;
	}
}

function reconcileRegion(parent: Node, start: Node, end: Node, placed: Node[], next: Node[]): void {
	const keep = new Set(next);
	for (const node of placed) {
		if (!keep.has(node)) parent.removeChild(unwrap(node));
	}
	let cursor = start.nextSibling;
	const endNode = unwrap(end);
	for (const node of next) {
		if (unwrap(cursor as Node) === unwrap(node)) {
			cursor = cursor?.nextSibling ?? null;
			continue;
		}
		parent.insertBefore(unwrap(node), cursor === null ? endNode : (unwrap(cursor) as ChildNode));
	}
	while (cursor !== null && unwrap(cursor) !== endNode) {
		const following = cursor.nextSibling;
		parent.removeChild(unwrap(cursor) as ChildNode);
		cursor = following;
	}
	placed.length = 0;
	placed.push(...next);
}

type Arm = { ctx: Ctx | undefined };

function scopedChild<A, E>(
	child: Safe<A, E>,
	arm: Arm,
	owner: Ctx | undefined,
	host?: Host,
): Safe<A, E> {
	return new Safe<A, E>((ctx) => {
		const previous = arm.ctx;
		arm.ctx = undefined;
		if (previous !== undefined) closeCtx(previous, Outcome.interrupt());
		const region = deriveCtx(ctx, { fresh: true });
		pushCtx(region, owner);
		if (host !== undefined) bindHost(host, region);
		let exit: Outcome<A, E> | Promise<Outcome<A, E>>;
		try {
			exit = exec(child, region);
		} finally {
			popCtx();
		}
		const finish = (outcome: Outcome<A, E>): Outcome<A, E> | Promise<Outcome<A, E>> => {
			if (outcome._tag === "success") {
				arm.ctx = region;
				return outcome;
			}
			return closeCtx(region, outcome);
		};
		return isThenable(exit) ? exit.then(finish) : finish(exit);
	});
}

export function materialize<A extends ChildValue>(child: Safe<A, never>): Node;
export function materialize<A extends ChildValue, E>(child: Safe<A, E>, slots: SlotProps<E>): Node;
export function materialize<A extends ChildValue, E>(
	child: Safe<A, E>,
	slots?: undefined,
	host?: Host,
): Node;
export function materialize<A extends ChildValue, E>(
	child: Safe<A, E>,
	slots?: LooseSlots<E>,
	host?: Host,
): Node {
	const report = currentDefectHandler() ?? fallbackDefectReport;
	const owner = currentCtx();
	const arm: Arm = { ctx: undefined };
	const h = host ?? currentHost();
	const mount = task(() => scopedChild(child, arm, owner, h));
	const start = h.createComment(regionData(h, "m", "p"));
	const end = h.createComment(closeData(h));
	const region = h.createFragment();
	region.append(start, end);
	const unsub = watch(
		() => renderMount(mount(), slots, report),
		(next) => {
			(start as Comment).data = `[m${slotByte(mount.peek())}`;
			const anchor = start.parentNode;
			if (anchor !== null) {
				let current = start.nextSibling;
				while (current !== null && current !== end) {
					const following = current.nextSibling;
					anchor.removeChild(unwrap(current) as Node & ChildNode);
					current = following;
				}
			}
			const target = end.parentNode;
			if (target !== null) target.insertBefore(unwrap(toNode(next, h)), unwrap(end));
		},
	);
	const pending = pendingSet(owner);
	if (pending !== undefined) {
		let done = false;
		const settled = new Promise<void>((resolve) => {
			const unsub = mount.subscribe((m) => {
				if (done || m._tag === "initial" || m._tag === "pending") return;
				done = true;
				unsub();
				resolve();
			});
		});
		pending.add(settled);
		defer(() => {
			done = true;
		});
	}
	defer(() => {
		unsub();
		if (arm.ctx !== undefined) closeCtx(arm.ctx, Outcome.interrupt());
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
