import type { Outcome } from "./outcome.ts";
import { Runtime } from "./runtime.ts";
import type { Safe } from "./safe.ts";

export type Mount<A, E> =
	| { readonly _tag: "initial" }
	| { readonly _tag: "pending"; readonly previous?: Outcome<A, E> }
	| Outcome<A, E>;

interface SourceNode {
	readonly subs: Set<Subscriber>;
}

interface Observer {
	readonly deps: Set<SourceNode>;
}

interface Runnable extends Observer {
	readonly alive: boolean;
	run(): void;
}

type Subscriber = ComputedNode<any> | Runnable;

const observerStack: Subscriber[] = [];
const evalStack: ComputedNode<any>[] = [];
const flushQueue = new Set<Runnable>();
const marked = new Set<ComputedNode<any>>();
let batchDepth = 0;
let flushing = false;

const currentObserver = (): Subscriber | undefined => observerStack[observerStack.length - 1];

function link(source: SourceNode, observer: Subscriber): void {
	source.subs.add(observer);
	observer.deps.add(source);
}

function unlink(observer: Subscriber): void {
	for (const source of observer.deps) {
		source.subs.delete(observer);
		if (source instanceof TaskNode) source.checkRelease();
	}
	observer.deps.clear();
}

function propagate(source: SourceNode): void {
	for (const observer of [...source.subs]) {
		if (observer instanceof ComputedNode) {
			if (observer.dirty) continue;
			observer.dirty = true;
			marked.add(observer);
			if (observer.subs.size > 0) observer.recompute();
		} else if (observer.alive) {
			flushQueue.add(observer);
		}
	}
}

function sweep(): void {
	if (marked.size === 0) return;
	for (const node of marked) {
		if (node.dirty && node.subs.size === 0) unlink(node);
	}
	marked.clear();
}

function flush(): void {
	if (flushing || batchDepth > 0) return;
	flushing = true;
	try {
		for (;;) {
			const next = flushQueue.values().next();
			if (next.done === true) break;
			const watcher = next.value;
			flushQueue.delete(watcher);
			watcher.run();
		}
	} finally {
		flushing = false;
	}
	sweep();
}

class Watcher<T> implements Runnable {
	readonly deps = new Set<SourceNode>();
	alive = true;

	constructor(
		readonly fn: () => T,
		readonly notify: (value: T) => void,
	) {}

	run(): void {
		if (!this.alive) return;
		unlink(this);
		observerStack.push(this);
		let value: T;
		try {
			value = this.fn();
		} finally {
			observerStack.pop();
		}
		this.notify(value);
	}

	kill(): void {
		if (!this.alive) return;
		this.alive = false;
		unlink(this);
	}
}

class HostListener<T> implements Runnable {
	readonly deps = new Set<SourceNode>();
	alive = true;

	constructor(
		readonly read: () => T,
		readonly notify: (value: T) => void,
	) {}

	run(): void {
		if (this.alive) this.notify(this.read());
	}

	kill(): void {
		this.alive = false;
	}
}

function subscribeHost<T>(
	source: SourceNode,
	read: () => T,
	notify: (value: T) => void,
): () => void {
	const listener = new HostListener(read, notify);
	source.subs.add(listener);
	return () => {
		listener.kill();
		source.subs.delete(listener);
		if (source instanceof TaskNode) source.checkRelease();
	};
}

class SignalNode<A> implements SourceNode {
	readonly subs = new Set<Subscriber>();

	constructor(
		private current: A,
		private readonly equals: (prev: A, next: A) => boolean = Object.is,
	) {}

	get(): A {
		const observer = currentObserver();
		if (observer !== undefined) link(this, observer);
		return this.current;
	}

	peek(): A {
		return this.current;
	}

	set(value: A): void {
		if (this.equals(this.current, value)) return;
		this.current = value;
		try {
			propagate(this);
		} finally {
			flush();
		}
	}
}

class ComputedNode<A> implements Observer, SourceNode {
	readonly subs = new Set<Subscriber>();
	readonly deps = new Set<SourceNode>();
	dirty = true;
	private value!: A;
	private hasValue = false;

	constructor(
		readonly fn: () => A,
		private readonly equals: (prev: A, next: A) => boolean = Object.is,
	) {}

	get(): A {
		const value = this.pull();
		const observer = currentObserver();
		if (observer !== undefined) link(this, observer);
		return value;
	}

	peek(): A {
		return this.pull();
	}

	private pull(): A {
		if (this.dirty) this.recompute();
		if (evalStack.length === 0) flush();
		return this.value;
	}

	recompute(): void {
		if (evalStack.includes(this)) {
			throw new Error("safe-ts signal: computed dependency cycle");
		}
		unlink(this);
		evalStack.push(this);
		observerStack.push(this);
		let next: A;
		try {
			next = this.fn();
		} finally {
			observerStack.pop();
			evalStack.pop();
		}
		this.dirty = false;
		marked.delete(this);
		if (this.hasValue && this.equals(this.value, next)) return;
		this.hasValue = true;
		this.value = next;
		propagate(this);
	}
}

class TaskNode<A, E, Args extends unknown[]> implements SourceNode {
	readonly subs = new Set<Subscriber>();
	private mount: Mount<A, E> = { _tag: "initial" };
	private settled: Outcome<A, E> | undefined;
	private args: Args | undefined;
	private watcher: Watcher<Safe<A, E>> | undefined;
	private controller: AbortController | undefined;
	private started = false;
	private releaseScheduled = false;

	constructor(private readonly fn: (...args: Args) => Safe<A, E>) {}

	get(): Mount<A, E> {
		const observer = currentObserver();
		if (observer !== undefined) {
			const first = this.subs.size === 0;
			link(this, observer);
			if (first) this.scheduleActivation();
		}
		return this.mount;
	}

	peek(): Mount<A, E> {
		return this.mount;
	}

	call(...args: Args): void {
		this.args = args;
		this.started = true;
		const safe = untrack(() => this.fn(...args));
		this.startRun(safe);
	}

	checkRelease(): void {
		if (this.releaseScheduled || this.subs.size > 0) return;
		this.releaseScheduled = true;
		queueMicrotask(() => {
			this.releaseScheduled = false;
			if (this.subs.size === 0) this.release();
		});
	}

	private scheduleActivation(): void {
		queueMicrotask(() => {
			if (this.watcher === undefined && this.subs.size > 0) this.activate();
		});
	}

	private activate(): void {
		this.watcher = new Watcher(
			() => this.fn(...(this.args ?? ([] as unknown as Args))),
			(safe) => this.startRun(safe),
		);
		if (this.fn.length === 0 || this.started) this.watcher.run();
	}

	private release(): void {
		if (this.watcher !== undefined) {
			this.watcher.kill();
			this.watcher = undefined;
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
		this.mount = { _tag: "pending", previous: this.settled };
		try {
			propagate(this);
		} finally {
			flush();
		}
		Runtime.run(safe, { signal: controller.signal }).then((outcome) => {
			if (this.controller !== controller) return;
			this.controller = undefined;
			if (outcome._tag === "interrupt") return;
			this.settled = outcome;
			this.mount = outcome;
			try {
				propagate(this);
			} finally {
				flush();
			}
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
	const node = new SignalNode(value, options?.equals);
	const accessor = (...args: [next?: A]): unknown => {
		if (args.length === 0) return node.get();
		node.set(args[0] as A);
		return undefined;
	};
	return Object.assign(accessor, {
		peek: (): A => node.peek(),
		subscribe: (notify: (value: A) => void): (() => void) =>
			subscribeHost(node, () => node.peek(), notify),
	}) as Signal<A>;
}

export function computed<A>(fn: () => A, options?: SignalOptions<A>): Computed<A> {
	const node = new ComputedNode(fn, options?.equals);
	const accessor = (): A => node.get();
	return Object.assign(accessor, {
		peek: (): A => node.peek(),
		subscribe: (notify: (value: A) => void): (() => void) =>
			subscribeHost(node, () => node.peek(), notify),
	}) as Computed<A>;
}

export function task<A, E>(fn: () => Safe<A, E>): Task<A, E, []>;
export function task<A, E, Args extends unknown[]>(
	fn: (...args: Args) => Safe<A, E>,
): Task<A, E, Args>;
export function task<A, E, Args extends unknown[]>(
	fn: (...args: Args) => Safe<A, E>,
): Task<A, E, Args> {
	const node = new TaskNode(fn);
	const accessor = (): Mount<A, E> => node.get();
	return Object.defineProperties(accessor, {
		peek: {
			value: (): Mount<A, E> => node.peek(),
			writable: true,
			configurable: true,
		},
		subscribe: {
			value: (notify: (mount: Mount<A, E>) => void): (() => void) =>
				subscribeHost(node, () => node.peek(), notify),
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
	const watcher = new Watcher(source as () => A, notify);
	watcher.run();
	return () => watcher.kill();
}

export function batch<A>(fn: () => A): A {
	batchDepth++;
	try {
		return fn();
	} finally {
		batchDepth--;
		if (batchDepth === 0) flush();
	}
}

export function untrack<A>(fn: () => A): A {
	const saved = observerStack.length;
	observerStack.length = 0;
	try {
		return fn();
	} finally {
		observerStack.length = saved;
	}
}
