import { type Outcome, Runtime, type Safe } from "@gjuoun/safe-ts";

export type Mount<A, E> =
	| { readonly _tag: "initial" }
	| { readonly _tag: "pending"; readonly previous?: Outcome<A, E> }
	| Outcome<A, E>;

interface Link {
	version: number;
	dep: DepNode;
	sub: SubNode;
	prevDep: Link | undefined;
	nextDep: Link | undefined;
	prevSub: Link | undefined;
	nextSub: Link | undefined;
}

interface SignalNode<A> {
	currentValue: A;
	pendingValue: A;
	subs: Link | undefined;
	subsTail: Link | undefined;
	flags: number;
	equals: (prev: A, next: A) => boolean;
	taskRef: TaskNode<any, any, any> | undefined;
}

interface ComputedNode<A> {
	value: A | undefined;
	hasValue: boolean;
	getter: (previousValue?: A) => A;
	subs: Link | undefined;
	subsTail: Link | undefined;
	deps: Link | undefined;
	depsTail: Link | undefined;
	flags: number;
	equals: (prev: A, next: A) => boolean;
}

interface EffectNode {
	fn: () => unknown;
	cleanup: (() => void) | undefined;
	subs: Link | undefined;
	subsTail: Link | undefined;
	deps: Link | undefined;
	depsTail: Link | undefined;
	flags: number;
}

type DepNode = SignalNode<any> | ComputedNode<any>;
type SubNode = ComputedNode<any> | EffectNode;

const Mutable = 1;
const Watching = 2;
const RecursedCheck = 4;
const Recursed = 8;
const Dirty = 16;
const Pending = 32;

let cycle = 0;
let runDepth = 0;
let batchDepth = 0;
let notifyIndex = 0;
let queuedLength = 0;
let activeSub: SubNode | undefined;
const queued: EffectNode[] = [];

function setActiveSub(sub: SubNode | undefined): SubNode | undefined {
	const prevSub = activeSub;
	activeSub = sub;
	return prevSub;
}

function link(dep: DepNode, sub: SubNode, version: number): void {
	const prevDep = sub.depsTail;
	if (prevDep !== undefined && prevDep.dep === dep) return;
	const nextDep = prevDep !== undefined ? prevDep.nextDep : sub.deps;
	if (nextDep !== undefined && nextDep.dep === dep) {
		nextDep.version = version;
		sub.depsTail = nextDep;
		return;
	}
	const prevSub = dep.subsTail;
	if (prevSub !== undefined && prevSub.version === version && prevSub.sub === sub) return;
	const newLink: Link = {
		version,
		dep,
		sub,
		prevDep,
		nextDep,
		prevSub,
		nextSub: undefined,
	};
	sub.depsTail = newLink;
	dep.subsTail = newLink;
	if (nextDep !== undefined) nextDep.prevDep = newLink;
	if (prevDep !== undefined) prevDep.nextDep = newLink;
	else sub.deps = newLink;
	if (prevSub !== undefined) prevSub.nextSub = newLink;
	else dep.subs = newLink;
}

function unlink(l: Link, sub: SubNode = l.sub): Link | undefined {
	const { dep, prevDep, nextDep, nextSub, prevSub } = l;
	if (nextDep !== undefined) nextDep.prevDep = prevDep;
	else sub.depsTail = prevDep;
	if (prevDep !== undefined) prevDep.nextDep = nextDep;
	else sub.deps = nextDep;
	if (nextSub !== undefined) nextSub.prevSub = prevSub;
	else dep.subsTail = prevSub;
	if (prevSub !== undefined) prevSub.nextSub = nextSub;
	else {
		dep.subs = nextSub;
		if (nextSub === undefined) unwatched(dep);
	}
	return nextDep;
}

function propagate(startLink: Link, innerWrite: boolean): void {
	let next = startLink.nextSub;
	let link: Link = startLink;
	let stack: { value: Link | undefined; prev: typeof stack } | undefined;
	top: for (;;) {
		const sub: SubNode = link.sub;
		let flags = sub.flags;
		if (!(flags & (RecursedCheck | Recursed | Dirty | Pending))) {
			sub.flags = flags | Pending;
			if (innerWrite) sub.flags |= Recursed;
		} else if (!(flags & (RecursedCheck | Recursed))) {
			flags = 0;
		} else if (!(flags & RecursedCheck)) {
			sub.flags = (flags & ~Recursed) | Pending;
		} else if (!(flags & (Dirty | Pending)) && isValidLink(link as Link, sub)) {
			sub.flags = flags | (Recursed | Pending);
			flags &= 1;
		} else {
			flags = 0;
		}
		if (flags & Watching) notify(sub as EffectNode);
		if (flags & Mutable) {
			const subSubs: Link | undefined = sub.subs;
			if (subSubs !== undefined) {
				link = subSubs;
				const nextSub = link.nextSub;
				if (nextSub !== undefined) {
					stack = { value: next, prev: stack };
					next = nextSub;
				}
				continue;
			}
		}
		if (next !== undefined) {
			link = next;
			next = link.nextSub;
			continue;
		}
		while (stack !== undefined) {
			const lv = stack.value;
			stack = stack.prev;
			if (lv !== undefined) {
				link = lv;
				next = link.nextSub;
				continue top;
			}
		}
		break;
	}
}

function checkDirty(startLink: Link | undefined, startSub: SubNode): boolean {
	if (startLink === undefined) return false;
	let link: Link | undefined = startLink;
	let sub: SubNode = startSub;
	let stack: { value: Link; prev: typeof stack } | undefined;
	let checkDepth = 0;
	let dirty = false;
	top: for (;;) {
		const dep: DepNode = (link as Link).dep;
		const flags = dep.flags;
		if (sub.flags & Dirty) {
			dirty = true;
		} else if ((flags & (Mutable | Dirty)) === (Mutable | Dirty)) {
			const subs = dep.subs as Link;
			if (update(dep)) {
				if (subs.nextSub !== undefined) shallowPropagate(subs);
				dirty = true;
			}
		} else if ((flags & (Mutable | Pending)) === (Mutable | Pending)) {
			stack = { value: link as Link, prev: stack };
			link = (dep as ComputedNode<any>).deps as Link;
			sub = dep as SubNode;
			++checkDepth;
			continue;
		}
		if (!dirty) {
			const nextDep: Link | undefined = (link as Link).nextDep;
			if (nextDep !== undefined) {
				link = nextDep;
				continue;
			}
		}
		while (checkDepth-- > 0) {
			link = stack?.value as Link;
			stack = stack?.prev;
			if (dirty) {
				const subs = sub.subs as Link;
				if (update(sub as DepNode)) {
					if (subs.nextSub !== undefined) shallowPropagate(subs);
					sub = link.sub;
					continue;
				}
				dirty = false;
			} else {
				sub.flags &= ~Pending;
			}
			sub = link.sub;
			const nextDep: Link | undefined = (link as Link).nextDep;
			if (nextDep !== undefined) {
				link = nextDep;
				continue top;
			}
		}
		return dirty && !!sub.flags;
	}
}

function shallowPropagate(startLink: Link): void {
	let link: Link | undefined = startLink;
	do {
		const sub = link.sub;
		const flags = sub.flags;
		if ((flags & (Pending | Dirty)) === Pending) {
			sub.flags = flags | Dirty;
			if ((flags & (Watching | RecursedCheck)) === Watching) notify(sub as EffectNode);
		}
		link = link.nextSub;
	} while (link !== undefined);
}

function isValidLink(checkLink: Link, sub: SubNode): boolean {
	let link = sub.depsTail;
	while (link !== undefined) {
		if (link === checkLink) return true;
		link = link.prevDep;
	}
	return false;
}

function update(node: DepNode): boolean {
	if ("getter" in node) return updateComputed(node);
	return updateSignal(node);
}

function updateSignal(s: SignalNode<any>): boolean {
	s.flags = Mutable;
	if (s.equals(s.currentValue, s.pendingValue)) {
		s.pendingValue = s.currentValue;
		return false;
	}
	s.currentValue = s.pendingValue;
	return true;
}

function updateComputed<A>(c: ComputedNode<A>): boolean {
	c.depsTail = undefined;
	c.flags = Mutable | RecursedCheck;
	const prevSub = setActiveSub(c);
	try {
		++cycle;
		const oldValue = c.value;
		const next = c.getter(oldValue);
		if (c.hasValue && c.equals(oldValue as A, next)) return false;
		c.value = next;
		c.hasValue = true;
		return true;
	} catch (err) {
		c.flags |= Dirty;
		throw err;
	} finally {
		activeSub = prevSub;
		c.flags &= ~RecursedCheck;
		purgeDeps(c);
	}
}

function unwatched(node: DepNode | EffectNode): void {
	if ("getter" in node) {
		const c = node as ComputedNode<any>;
		if (c.depsTail !== undefined) {
			c.flags = Mutable | Dirty;
			disposeAllDepsInReverse(c);
		}
	} else if ("currentValue" in node) {
		const s = node as SignalNode<any>;
		if (s.taskRef !== undefined) s.taskRef.scheduleRelease();
	} else {
		disposeEffect(node as EffectNode);
	}
}

function disposeAllDepsInReverse(sub: SubNode): void {
	let link = sub.depsTail;
	while (link !== undefined) {
		const prev = link.prevDep;
		unlink(link, sub);
		link = prev;
	}
}

function purgeDeps(sub: SubNode): void {
	const depsTail = sub.depsTail;
	let dep = depsTail !== undefined ? depsTail.nextDep : sub.deps;
	while (dep !== undefined) dep = unlink(dep, sub);
}

function notify(effect: EffectNode): void {
	let insertIndex = queuedLength;
	const firstInsertedIndex = insertIndex;
	let cur: EffectNode | undefined = effect;
	for (;;) {
		queued[insertIndex++] = cur;
		cur.flags &= ~Watching;
		const nextEffect = cur.subs?.sub;
		if (nextEffect === undefined || !(nextEffect.flags & Watching)) break;
		cur = nextEffect as EffectNode;
	}
	queuedLength = insertIndex;
	let lo = firstInsertedIndex;
	let hi = insertIndex;
	while (lo < --hi) {
		const left = queued[lo] as EffectNode;
		queued[lo++] = queued[hi] as EffectNode;
		queued[hi] = left;
	}
}

function flush(): void {
	try {
		while (notifyIndex < queuedLength) {
			const effect = queued[notifyIndex] as EffectNode;
			queued[notifyIndex++] = undefined as unknown as EffectNode;
			runEffect(effect);
		}
	} finally {
		while (notifyIndex < queuedLength) {
			const effect = queued[notifyIndex] as EffectNode;
			queued[notifyIndex++] = undefined as unknown as EffectNode;
			effect.flags |= Watching | Recursed;
		}
		notifyIndex = 0;
		queuedLength = 0;
	}
}

function runEffect(e: EffectNode): void {
	const flags = e.flags;
	let shouldRun = (flags & Dirty) !== 0;
	if (!shouldRun && flags & Pending) {
		shouldRun = checkDirty(e.deps, e);
		if (!shouldRun) e.flags = flags & ~Pending;
	}
	if (shouldRun) {
		if (e.cleanup !== undefined) {
			runCleanup(e);
			if (!e.flags) return;
		}
		e.depsTail = undefined;
		e.flags = Watching | RecursedCheck;
		const prevSub = setActiveSub(e);
		try {
			++cycle;
			++runDepth;
			const c = e.fn();
			e.cleanup = typeof c === "function" ? (c as () => void) : undefined;
		} finally {
			--runDepth;
			activeSub = prevSub;
			e.flags &= ~RecursedCheck;
			purgeDeps(e);
		}
	} else if (e.deps !== undefined) {
		e.flags = Watching;
	}
}

function runCleanup(e: EffectNode): void {
	const cleanup = e.cleanup;
	e.cleanup = undefined;
	const prevSub = activeSub;
	activeSub = undefined;
	try {
		cleanup?.();
	} finally {
		activeSub = prevSub;
	}
}

function disposeEffect(e: EffectNode): void {
	e.flags = 0;
	disposeAllDepsInReverse(e);
	const sub = e.subs;
	if (sub !== undefined) unlink(sub);
	if (e.cleanup !== undefined) runCleanup(e);
}

function createEffect(fn: () => unknown): () => void {
	const e: EffectNode = {
		fn,
		cleanup: undefined,
		subs: undefined,
		subsTail: undefined,
		deps: undefined,
		depsTail: undefined,
		flags: Watching | RecursedCheck,
	};
	const prevSub = setActiveSub(e);
	try {
		++runDepth;
		const c = fn();
		e.cleanup = typeof c === "function" ? (c as () => void) : undefined;
	} finally {
		--runDepth;
		activeSub = prevSub;
		e.flags &= ~RecursedCheck;
	}
	let stopped = false;
	return () => {
		if (stopped) return;
		stopped = true;
		disposeEffect(e);
	};
}

function commitSignal(s: SignalNode<any>): void {
	if (s.flags & Dirty) {
		if (updateSignal(s)) {
			const subs = s.subs;
			if (subs !== undefined) shallowPropagate(subs);
		}
	}
}

function readSignal<A>(s: SignalNode<A>): A {
	commitSignal(s);
	const sub = activeSub;
	if (sub !== undefined) link(s, sub, cycle);
	return s.currentValue;
}

function writeSignal<A>(s: SignalNode<A>, value: A): void {
	if (!s.equals(s.pendingValue, value)) {
		s.pendingValue = value;
		s.flags = Mutable | Dirty;
		const subs = s.subs;
		if (subs !== undefined) {
			propagate(subs, !!runDepth);
			if (!batchDepth) flush();
		}
	}
}

function readComputed<A>(c: ComputedNode<A>): A {
	if (c.flags & RecursedCheck) {
		throw new Error("safe-ts signal: computed dependency cycle");
	}
	const flags = c.flags;
	let recompute = (flags & Dirty) !== 0;
	if (!recompute && flags & Pending) {
		recompute = checkDirty(c.deps, c);
		if (!recompute) c.flags = flags & ~Pending;
	}
	if (recompute) {
		if (updateComputed(c)) {
			const subs = c.subs;
			if (subs !== undefined) shallowPropagate(subs);
		}
	} else if (!flags) {
		c.flags = Mutable | RecursedCheck;
		const prevSub = setActiveSub(c);
		try {
			c.value = c.getter();
			c.hasValue = true;
		} catch (err) {
			c.flags |= Dirty;
			throw err;
		} finally {
			activeSub = prevSub;
			c.flags &= ~RecursedCheck;
		}
	}
	const sub = activeSub;
	if (sub !== undefined) link(c, sub, cycle);
	return c.value as A;
}

function peekComputed<A>(c: ComputedNode<A>): A {
	const prevSub = setActiveSub(undefined);
	try {
		return readComputed(c);
	} finally {
		activeSub = prevSub;
	}
}

function subscribeTo<A>(read: () => A, notify: (value: A) => void): () => void {
	let first = true;
	return createEffect(() => {
		const value = read();
		if (first) {
			first = false;
			return;
		}
		untrack(() => notify(value));
	});
}

class TaskNode<A, E, Args extends unknown[]> {
	readonly mountNode: SignalNode<Mount<A, E>>;
	private settled: Outcome<A, E> | undefined;
	private args: Args | undefined;
	private stopEffect: (() => void) | undefined;
	private controller: AbortController | undefined;
	private started = false;
	private releaseScheduled = false;

	constructor(private readonly fn: (...args: Args) => Safe<A, E>) {
		this.mountNode = {
			currentValue: { _tag: "initial" },
			pendingValue: { _tag: "initial" },
			subs: undefined,
			subsTail: undefined,
			flags: Mutable,
			equals: Object.is,
			taskRef: undefined,
		};
		this.mountNode.taskRef = this as unknown as TaskNode<any, any, any>;
	}

	get(): Mount<A, E> {
		const wasUnwatched = this.mountNode.subs === undefined;
		const value = readSignal(this.mountNode);
		if (wasUnwatched) this.scheduleActivation();
		return value;
	}

	peek(): Mount<A, E> {
		commitSignal(this.mountNode);
		return this.mountNode.currentValue;
	}

	call(...args: Args): void {
		this.args = args;
		this.started = true;
		const safe = untrack(() => this.fn(...args));
		this.startRun(safe);
	}

	scheduleRelease(): void {
		if (this.releaseScheduled) return;
		this.releaseScheduled = true;
		queueMicrotask(() => {
			this.releaseScheduled = false;
			if (this.mountNode.subs === undefined) this.release();
		});
	}

	private scheduleActivation(): void {
		queueMicrotask(() => {
			if (this.stopEffect === undefined && this.mountNode.subs !== undefined) this.activate();
		});
	}

	private activate(): void {
		if (this.fn.length === 0) {
			this.stopEffect = createEffect(() => {
				const safe = this.fn(...((this.args ?? []) as unknown as Args));
				untrack(() => this.startRun(safe));
			});
		} else if (this.started) {
			this.startRun(untrack(() => this.fn(...((this.args ?? []) as unknown as Args))));
		}
	}

	private release(): void {
		if (this.stopEffect !== undefined) {
			this.stopEffect();
			this.stopEffect = undefined;
		}
		if (this.controller !== undefined) {
			this.controller.abort();
			this.controller = undefined;
		}
	}

	private startRun(safe: Safe<A, E>): void {
		if (this.controller !== undefined) {
			this.controller.abort();
			this.controller = undefined;
		}
		const controller = new AbortController();
		this.controller = controller;
		writeSignal(this.mountNode, { _tag: "pending", previous: this.settled });
		Runtime.run(safe, { signal: controller.signal }).then((outcome) => {
			if (this.controller !== controller) return;
			this.controller = undefined;
			if (outcome._tag === "interrupt") return;
			this.settled = outcome;
			writeSignal(this.mountNode, outcome);
		});
	}
}

export interface Signal<A> {
	(): A;
	(value: A): void;
	peek(): A;
	subscribe(notify: (value: A) => void): () => void;
}

export interface Computed<A> {
	(): A;
	peek(): A;
	subscribe(notify: (value: A) => void): () => void;
}

export interface Task<A, E, Args extends unknown[] = []> {
	(): Mount<A, E>;
	peek(): Mount<A, E>;
	subscribe(notify: (mount: Mount<A, E>) => void): () => void;
	call(...args: Args): void;
}

export interface SignalOptions<A> {
	readonly equals?: (prev: A, next: A) => boolean;
}

export function signal<A>(value: A, options?: SignalOptions<A>): Signal<A> {
	const node: SignalNode<A> = {
		currentValue: value,
		pendingValue: value,
		subs: undefined,
		subsTail: undefined,
		flags: Mutable,
		equals: options?.equals ?? Object.is,
		taskRef: undefined,
	};
	const accessor = (...args: [next?: A]): unknown => {
		if (args.length === 0) return readSignal(node);
		writeSignal(node, args[0] as A);
		return undefined;
	};
	return Object.assign(accessor, {
		peek: (): A => {
			commitSignal(node);
			return node.currentValue;
		},
		subscribe: (notify: (value: A) => void): (() => void) =>
			subscribeTo(() => readSignal(node), notify),
	}) as Signal<A>;
}

export function computed<A>(fn: () => A, options?: SignalOptions<A>): Computed<A> {
	const node: ComputedNode<A> = {
		value: undefined,
		hasValue: false,
		getter: fn,
		subs: undefined,
		subsTail: undefined,
		deps: undefined,
		depsTail: undefined,
		flags: 0,
		equals: options?.equals ?? Object.is,
	};
	const accessor = (): A => readComputed(node);
	return Object.assign(accessor, {
		peek: (): A => peekComputed(node),
		subscribe: (notify: (value: A) => void): (() => void) =>
			subscribeTo(() => readComputed(node), notify),
	}) as Computed<A>;
}

export function task<A, E>(fn: () => Safe<A, E>): Task<A, E, []>;
export function task<A, E, Args extends unknown[]>(
	fn: (...args: Args) => Safe<A, E>,
): Task<A, E, Args>;
export function task<A, E, Args extends unknown[]>(
	fn: (...args: Args) => Safe<A, E>,
): Task<A, E, Args> {
	const node = new TaskNode<A, E, Args>(fn);
	const accessor = (): Mount<A, E> => node.get();
	return Object.defineProperties(accessor, {
		peek: {
			value: (): Mount<A, E> => node.peek(),
			writable: true,
			configurable: true,
		},
		subscribe: {
			value: (notify: (mount: Mount<A, E>) => void): (() => void) =>
				subscribeTo(() => node.get(), notify),
			writable: true,
			configurable: true,
		},
		call: {
			value: (...args: Args): void => node.call(...args),
			writable: true,
			configurable: true,
		},
	}) as Task<A, E, Args>;
}

export function watch<A>(
	source: Signal<A> | Computed<A> | (() => A),
	notify: (value: A) => void,
): () => void {
	const read = source as () => A;
	return createEffect(() => {
		const value = read();
		untrack(() => notify(value));
	});
}

export function batch<A>(fn: () => A): A {
	++batchDepth;
	try {
		return fn();
	} finally {
		if (--batchDepth === 0) flush();
	}
}

export function untrack<A>(fn: () => A): A {
	const prevSub = setActiveSub(undefined);
	try {
		return fn();
	} finally {
		activeSub = prevSub;
	}
}
