import { type AllA, type AllE, type AllSettledA, all, allSettled } from "./all.ts";
import { type Clock, Clocks } from "./clock.ts";
import {
	catchAllSafe,
	delay,
	type ForEachOptions,
	flatMapSafe,
	forEach,
	mapSafe,
	type RaceOptions,
	race,
	tapSafe,
} from "./combinators.ts";

import { isThenable, Outcome } from "./outcome.ts";
import {
	CallScheduler,
	foreverScheduler,
	NEVER_ABORTED,
	REAL_FOREVER,
	type Scheduler,
} from "./scheduler.ts";
import { Scope } from "./scope.ts";

export interface Ctx {
	readonly signal: AbortSignal;

	readonly restoreSignal: AbortSignal;

	readonly deferInterrupt?: boolean;

	readonly scope: Scope;

	readonly clock: Clock;
}

export { NEVER_ABORTED } from "./scheduler.ts";

export const deriveCtx = (
	ctx: Ctx,
	scope?: Scope,
	signal?: AbortSignal,
	restoreSignal?: AbortSignal,
	deferInterrupt?: boolean,
): Ctx => ({
	signal: signal === undefined ? ctx.signal : signal,
	restoreSignal: restoreSignal === undefined ? ctx.restoreSignal : restoreSignal,
	deferInterrupt: deferInterrupt === undefined ? ctx.deferInterrupt : deferInterrupt,
	scope: scope === undefined ? ctx.scope : scope,
	clock: ctx.clock,
});

export type SafeOp<S extends AnySafe = AnySafe> = (safe: S) => AnySafe;
type AnySafe = Safe<any, any>;

const SafeRunError = function (this: { cause: unknown }, cause: unknown) {
	this.cause = cause;
} as unknown as { new (cause: unknown): Error };

SafeRunError.prototype = Object.create(Error.prototype) as Error;
SafeRunError.prototype.name = "SafeRunError";
SafeRunError.prototype.message = "safe-ts: runSyncValue got a non-success outcome";

const FAILURE_CACHE = new WeakMap<object, Error>();

const runFailure = (cause: unknown): never => {
	if (cause instanceof Error) throw cause;
	if (typeof cause === "object" && cause !== null) {
		const cached = FAILURE_CACHE.get(cause);
		if (cached !== undefined) throw cached;
		const created = new SafeRunError(cause);
		FAILURE_CACHE.set(cause, created);
		throw created;
	}
	throw new SafeRunError(cause);
};

const ERR_CACHE = new WeakMap<object, FailSafe<unknown>>();

const isSafeLike = (value: unknown): value is Safe<any, any> =>
	value !== null && typeof value === "object" && (value as { kind?: number }).kind !== undefined;

const RUN = Symbol("safe-ts.run");
const FN: unique symbol = Symbol("safe-ts.fn");
const MAP_ERR: unique symbol = Symbol("safe-ts.mapErr");

type CallFn = (scheduler: Scheduler) => any;

class SafeBase<A, E> {
	get _tag(): "Safe" {
		return "Safe";
	}

	declare readonly _A: A;
	declare readonly _E: E;

	declare [FN]: CallFn | undefined;

	declare [MAP_ERR]: ((thrown: unknown) => any) | undefined;

	readonly body?: (ctx: Ctx) => Outcome<A, E> | Promise<Outcome<A, E>>;

	constructor(
		body?: (ctx: Ctx) => Outcome<A, E> | Promise<Outcome<A, E>>,
		sealed = false,
		fn?: CallFn,
		mapErr?: (thrown: unknown) => any,
	) {
		if (body !== undefined) this.body = body;
		if (sealed) this.sealed = true;
		if (fn !== undefined) this[FN] = fn;
		if (mapErr !== undefined) this[MAP_ERR] = mapErr;
	}

	declare sealed: boolean;

	[RUN](ctx: Ctx): BodyResult<A, E> {
		const fn = this[FN];
		if (fn === undefined) {
			const body = this.body;
			if (body === undefined) return Outcome.die(new TypeError("safe-ts: this Safe has no body"));
			return body(ctx);
		}
		return invokeCall(
			fn,
			this[MAP_ERR],
			ctx.signal,
			ctx.clock,
			ctx.deferInterrupt === true,
		) as BodyResult<A, E>;
	}

	[Symbol.iterator](): Iterator<Safe<A, E>, A, any> {
		return new SafeIterator(this);
	}

	[Symbol.asyncIterator](): AsyncIterator<Safe<A, E>, A, any> {
		return new SafeAsyncIterator(this);
	}

	static ok<A>(value: A): Safe<A, never> {
		return new PureSafe(value) as unknown as Safe<A, never>;
	}

	static err<E>(error: E): Safe<never, E> {
		if (typeof error !== "object" || error === null) {
			return new FailSafe(error) as unknown as Safe<never, E>;
		}
		const cached = ERR_CACHE.get(error);
		if (cached !== undefined) return cached as unknown as Safe<never, E>;
		const created = new FailSafe(error) as unknown as Safe<never, E>;
		ERR_CACHE.set(error, created as unknown as FailSafe<unknown>);
		return created;
	}

	static call<A>(fn: (scheduler: Scheduler) => A | PromiseLike<A>): Safe<Awaited<A>, never>;
	static call<A, E>(
		fn: (scheduler: Scheduler) => A | PromiseLike<A>,
		mapErr: (thrown: unknown) => E,
	): Safe<Awaited<A>, E>;
	static call<A, E>(
		fn: (scheduler: Scheduler) => A | PromiseLike<A>,
		mapErr?: (thrown: unknown) => E,
	): Safe<Awaited<A>, E> {
		if (isGeneratorFunction(fn)) {
			return new Safe<Awaited<A>, E>(() =>
				Outcome.die(
					new TypeError(
						"safe-ts: Safe.call got a generator function; use Safe.try(...) to sequence",
					),
				),
			);
		}
		return new Safe<Awaited<A>, E>(NO_BODY, true, fn as CallFn, mapErr) as Safe<Awaited<A>, E>;
	}

	static try<Y extends Yieldable, T>(body: () => Generator<Y, T, any>): Safe<T, YieldError<Y>>;
	static try<Y extends Yieldable, T>(body: () => AsyncGenerator<Y, T, any>): Safe<T, YieldError<Y>>;
	static try(body: () => AnyGenerator): Safe<unknown, unknown> {
		const sequence = new Safe((ctx) => {
			const scope = new Scope();
			const exit = drive(body(), deriveCtx(ctx, scope));
			return isThenable(exit) ? exit.then((e) => scope.close(e)) : scope.close(exit);
		});

		sequence.sealed = true;
		return sequence;
	}

	static defer(
		release: (outcome: Outcome<unknown, unknown>) => void | PromiseLike<void>,
	): Safe<void, never>;
	static defer<A, E>(
		acquire: Safe<A, E>,
		release: (resource: A, outcome: Outcome<unknown, unknown>) => void | PromiseLike<void>,
	): Safe<A, E>;
	static defer<A, E>(
		first: ((outcome: Outcome<unknown, unknown>) => void | PromiseLike<void>) | Safe<A, E>,
		release?: (resource: A, outcome: Outcome<unknown, unknown>) => void | PromiseLike<void>,
	): Safe<A, E> | Safe<void, never> {
		if (isSafeLike(first)) {
			const acquire = first;
			const rel = release as (
				resource: A,
				outcome: Outcome<unknown, unknown>,
			) => void | PromiseLike<void>;
			return new Safe<A, E>((ctx) => {
				const exit = exec(acquire, deriveCtx(ctx, undefined, NEVER_ABORTED, ctx.signal));
				const after = (out: Outcome<A, E>): Outcome<A, E> => {
					if (out._tag !== "success") return out;
					ctx.scope.add((scopeOutcome) => rel(out.value, scopeOutcome));
					return ctx.signal.aborted ? Outcome.interrupt() : out;
				};
				return isThenable(exit) ? exit.then(after) : after(exit);
			});
		}
		const cleanup = first;
		return new Safe<void, never>((ctx) => {
			ctx.scope.add(cleanup);
			return ctx.signal.aborted ? Outcome.interrupt() : Outcome.succeed(undefined);
		});
	}

	static pipe<A, E>(safe: Safe<A, E>): Safe<A, E>;
	static pipe<A, E, T1 extends AnySafe>(safe: Safe<A, E>, op1: (safe: Safe<A, E>) => T1): T1;
	static pipe<A, E, T1 extends AnySafe, T2 extends AnySafe>(
		safe: Safe<A, E>,
		op1: (safe: Safe<A, E>) => T1,
		op2: (safe: T1) => T2,
	): T2;
	static pipe<A, E, T1 extends AnySafe, T2 extends AnySafe, T3 extends AnySafe>(
		safe: Safe<A, E>,
		op1: (safe: Safe<A, E>) => T1,
		op2: (safe: T1) => T2,
		op3: (safe: T2) => T3,
	): T3;
	static pipe<A, E, T1 extends AnySafe, T2 extends AnySafe, T3 extends AnySafe, T4 extends AnySafe>(
		safe: Safe<A, E>,
		op1: (safe: Safe<A, E>) => T1,
		op2: (safe: T1) => T2,
		op3: (safe: T2) => T3,
		op4: (safe: T3) => T4,
	): T4;
	static pipe<
		A,
		E,
		T1 extends AnySafe,
		T2 extends AnySafe,
		T3 extends AnySafe,
		T4 extends AnySafe,
		T5 extends AnySafe,
	>(
		safe: Safe<A, E>,
		op1: (safe: Safe<A, E>) => T1,
		op2: (safe: T1) => T2,
		op3: (safe: T2) => T3,
		op4: (safe: T3) => T4,
		op5: (safe: T4) => T5,
	): T5;
	static pipe<
		A,
		E,
		T1 extends AnySafe,
		T2 extends AnySafe,
		T3 extends AnySafe,
		T4 extends AnySafe,
		T5 extends AnySafe,
		T6 extends AnySafe,
	>(
		safe: Safe<A, E>,
		op1: (safe: Safe<A, E>) => T1,
		op2: (safe: T1) => T2,
		op3: (safe: T2) => T3,
		op4: (safe: T3) => T4,
		op5: (safe: T4) => T5,
		op6: (safe: T5) => T6,
	): T6;
	static pipe<
		A,
		E,
		T1 extends AnySafe,
		T2 extends AnySafe,
		T3 extends AnySafe,
		T4 extends AnySafe,
		T5 extends AnySafe,
		T6 extends AnySafe,
		T7 extends AnySafe,
	>(
		safe: Safe<A, E>,
		op1: (safe: Safe<A, E>) => T1,
		op2: (safe: T1) => T2,
		op3: (safe: T2) => T3,
		op4: (safe: T3) => T4,
		op5: (safe: T4) => T5,
		op6: (safe: T5) => T6,
		op7: (safe: T6) => T7,
	): T7;
	static pipe<
		A,
		E,
		T1 extends AnySafe,
		T2 extends AnySafe,
		T3 extends AnySafe,
		T4 extends AnySafe,
		T5 extends AnySafe,
		T6 extends AnySafe,
		T7 extends AnySafe,
		T8 extends AnySafe,
	>(
		safe: Safe<A, E>,
		op1: (safe: Safe<A, E>) => T1,
		op2: (safe: T1) => T2,
		op3: (safe: T2) => T3,
		op4: (safe: T3) => T4,
		op5: (safe: T4) => T5,
		op6: (safe: T5) => T6,
		op7: (safe: T6) => T7,
		op8: (safe: T7) => T8,
	): T8;
	static pipe<A, E, T1 extends AnySafe>(
		safe: Safe<A, E>,
		ops: readonly [(safe: Safe<A, E>) => T1],
	): T1;
	static pipe(
		safe: AnySafe,
		first?: readonly ((s: AnySafe) => AnySafe)[] | ((s: AnySafe) => AnySafe),
		...rest: ((s: AnySafe) => AnySafe)[]
	): AnySafe {
		const ops = Array.isArray(first) ? first : first === undefined ? rest : [first, ...rest];
		return ops.reduce<AnySafe>((acc, op) => op(acc), safe);
	}

	pipe(): Safe<A, E>;
	pipe<T1 extends AnySafe>(op1: (safe: Safe<A, E>) => T1): T1;
	pipe<T1 extends AnySafe, T2 extends AnySafe>(
		op1: (safe: Safe<A, E>) => T1,
		op2: (safe: T1) => T2,
	): T2;
	pipe<T1 extends AnySafe, T2 extends AnySafe, T3 extends AnySafe>(
		op1: (safe: Safe<A, E>) => T1,
		op2: (safe: T1) => T2,
		op3: (safe: T2) => T3,
	): T3;
	pipe<T1 extends AnySafe, T2 extends AnySafe, T3 extends AnySafe, T4 extends AnySafe>(
		op1: (safe: Safe<A, E>) => T1,
		op2: (safe: T1) => T2,
		op3: (safe: T2) => T3,
		op4: (safe: T3) => T4,
	): T4;
	pipe<
		T1 extends AnySafe,
		T2 extends AnySafe,
		T3 extends AnySafe,
		T4 extends AnySafe,
		T5 extends AnySafe,
	>(
		op1: (safe: Safe<A, E>) => T1,
		op2: (safe: T1) => T2,
		op3: (safe: T2) => T3,
		op4: (safe: T3) => T4,
		op5: (safe: T4) => T5,
	): T5;
	pipe<
		T1 extends AnySafe,
		T2 extends AnySafe,
		T3 extends AnySafe,
		T4 extends AnySafe,
		T5 extends AnySafe,
		T6 extends AnySafe,
	>(
		op1: (safe: Safe<A, E>) => T1,
		op2: (safe: T1) => T2,
		op3: (safe: T2) => T3,
		op4: (safe: T3) => T4,
		op5: (safe: T4) => T5,
		op6: (safe: T5) => T6,
	): T6;
	pipe<
		T1 extends AnySafe,
		T2 extends AnySafe,
		T3 extends AnySafe,
		T4 extends AnySafe,
		T5 extends AnySafe,
		T6 extends AnySafe,
		T7 extends AnySafe,
	>(
		op1: (safe: Safe<A, E>) => T1,
		op2: (safe: T1) => T2,
		op3: (safe: T2) => T3,
		op4: (safe: T3) => T4,
		op5: (safe: T4) => T5,
		op6: (safe: T5) => T6,
		op7: (safe: T6) => T7,
	): T7;
	pipe<
		T1 extends AnySafe,
		T2 extends AnySafe,
		T3 extends AnySafe,
		T4 extends AnySafe,
		T5 extends AnySafe,
		T6 extends AnySafe,
		T7 extends AnySafe,
		T8 extends AnySafe,
	>(
		op1: (safe: Safe<A, E>) => T1,
		op2: (safe: T1) => T2,
		op3: (safe: T2) => T3,
		op4: (safe: T3) => T4,
		op5: (safe: T4) => T5,
		op6: (safe: T5) => T6,
		op7: (safe: T6) => T7,
		op8: (safe: T7) => T8,
	): T8;
	pipe(...ops: ((s: AnySafe) => AnySafe)[]): AnySafe {
		return ops.reduce<AnySafe>((acc, op) => op(acc), this);
	}

	map<B>(f: (a: A) => B): Safe<B, E> {
		return mapSafe(this, f);
	}

	flatMap<B, E2>(f: (a: A) => Safe<B, E2>): Safe<B, E | E2> {
		return flatMapSafe(this, f);
	}

	tap(f: (a: A) => void): Safe<A, E> {
		return tapSafe(this, f);
	}

	catchAll<E2>(f: (e: E) => Safe<A, E2>): Safe<A, E2> {
		return catchAllSafe(this, f);
	}

	static all<const T extends readonly Safe<any, any>[]>(safes: T): Safe<AllA<T>, AllE<T>> {
		return all(safes);
	}

	static allSettled<const T extends readonly Safe<any, any>[]>(
		safes: T,
	): Safe<AllSettledA<T>, never> {
		return allSettled(safes);
	}

	static race<const T extends readonly Safe<any, any>[]>(
		safes: T,
		options?: RaceOptions,
	): Safe<AllA<T>[number], AllE<T>> {
		return race(safes, options);
	}

	static delay(ms: number): Safe<void, never> {
		return delay(ms);
	}

	static forEach<A, B, E>(
		items: readonly A[],
		f: (item: A, index: number) => Safe<B, E>,
		options?: ForEachOptions,
	): Safe<readonly B[], E> {
		return forEach(items, f, options);
	}
}

export type SafeBaseStatics = typeof SafeBase;
export interface SafeStatics extends SafeBaseStatics {}
export interface Safe<A, E> extends SafeBase<A, E> {}
export const Safe: SafeStatics = SafeBase as unknown as SafeStatics;

export type FusedOp = ((
	outcome: Outcome<any, any>,
	ctx: Ctx,
) => Outcome<any, any> | Promise<Outcome<any, any>>) & {
	mapFn?: (value: any) => any;
};

const chainOps = (
	pending: PromiseLike<Outcome<any, any>>,
	ops: FusedOp[],
	from: number,
	count: number,
	ctx: Ctx,
): Promise<Outcome<any, any>> => {
	let acc: Promise<Outcome<any, any>> = Promise.resolve(pending);
	for (let i = from; i < count; i++) {
		const op = ops[i] as FusedOp;
		acc = acc.then(
			(o) => op(o, ctx),
			(defect) => Outcome.die(defect),
		);
	}
	return acc;
};

const driveFused = (
	source: Safe<any, any>,
	ops: FusedOp[],
	count: number,
	ctx: Ctx,
): Outcome<any, any> | Promise<Outcome<any, any>> => {
	let out = exec(source, ctx);
	for (let i = 0; i < count; i++) {
		if (isThenable(out)) return chainOps(out, ops, i, count, ctx);
		out = (ops[i] as FusedOp)(out, ctx);
	}
	return out;
};

class FusedSafe extends SafeBase<any, any> {
	constructor(
		readonly source: Safe<any, any>,
		readonly ops: FusedOp[],
		readonly count: number,
	) {
		super((ctx) => driveFused(source, ops, count, ctx));
		this.sealed = true;
	}
}

export const appendOp = <A, E>(safe: Safe<any, any>, op: FusedOp): Safe<A, E> => {
	if (!(safe instanceof FusedSafe)) return appendFresh<A, E>(safe, [op]);
	const count = safe.count;
	const last = count === 0 ? undefined : safe.ops[count - 1];
	if (last?.mapFn !== undefined && op.mapFn !== undefined) {
		const ops = safe.ops.slice(0, count - 1);
		ops.push(composeMaps(last.mapFn, op.mapFn));
		return appendFresh<A, E>(safe.source, ops);
	}
	if (safe.ops.length === count) {
		safe.ops.push(op);
		return appendFresh<A, E>(safe.source, safe.ops);
	}
	const ops = safe.ops.slice(0, count);
	ops.push(op);
	return appendFresh<A, E>(safe.source, ops);
};

const composeMaps = (first: (value: any) => any, second: (value: any) => any): FusedOp => {
	const op = (outcome: Outcome<any, any>): Outcome<any, any> => {
		if (outcome._tag !== "success") return outcome;
		try {
			return Outcome.succeed(second(first(outcome.value)));
		} catch (defect) {
			return Outcome.die(defect);
		}
	};
	op.mapFn = (value: any) => second(first(value));
	return op;
};

const appendFresh = <A, E>(source: Safe<any, any>, ops: FusedOp[]): Safe<A, E> =>
	new FusedSafe(source, ops, ops.length) as unknown as Safe<A, E>;

class FailSafe<E> {
	constructor(readonly error: E) {}

	get _tag(): "Safe" {
		return "Safe";
	}

	[RUN](): Outcome<never, E> {
		return Outcome.fail(this.error);
	}
}

class PureSafe<A> {
	constructor(readonly value: A) {}

	get _tag(): "Safe" {
		return "Safe";
	}

	[RUN](): Outcome<A, never> {
		return Outcome.succeed(this.value);
	}

	[Symbol.iterator](): Iterator<Safe<A, never>, A, any> {
		return new PureIterator(this.value);
	}

	[Symbol.asyncIterator](): AsyncIterator<Safe<A, never>, A, any> {
		return new PureAsyncIterator(this.value);
	}
}

(SafeBase.prototype as { kind?: number }).kind = 0;
(PureSafe.prototype as { kind?: number }).kind = 1;
(FailSafe.prototype as { kind?: number }).kind = 2;

for (const direct of [PureSafe.prototype, FailSafe.prototype] as unknown as Record<string, unknown>[]) {
	for (const key of Reflect.ownKeys(SafeBase.prototype)) {
		if (key === "constructor" || key === "kind" || key in direct) continue;
		Object.defineProperty(
			direct,
			key,
			Object.getOwnPropertyDescriptor(SafeBase.prototype, key) as PropertyDescriptor,
		);
	}
}

class SafeAsyncIterator<A, E> implements AsyncIterator<Safe<A, E>, A, any> {
	#yielded = false;
	constructor(private readonly safe: Safe<A, E>) {}

	async next(input?: unknown): Promise<IteratorResult<Safe<A, E>, A>> {
		if (!this.#yielded) {
			this.#yielded = true;
			return { value: this.safe, done: false };
		}
		return { value: input as A, done: true };
	}

	async return(): Promise<IteratorResult<Safe<A, E>, A>> {
		return { value: undefined as A, done: true };
	}
}

class SafeIterator<A, E> implements Iterator<Safe<A, E>, A, any> {
	#yielded = false;
	constructor(private readonly safe: Safe<A, E>) {}

	next(input?: unknown): IteratorResult<Safe<A, E>, A> {
		if (!this.#yielded) {
			this.#yielded = true;
			return { value: this.safe, done: false };
		}
		return { value: input as A, done: true };
	}

	return(): IteratorResult<Safe<A, E>, A> {
		return { value: undefined as A, done: true };
	}
}

class PureAsyncIterator<A> implements AsyncIterator<Safe<A, never>, A, any> {
	constructor(private readonly value: A) {}

	async next(): Promise<IteratorResult<Safe<A, never>, A>> {
		return { value: this.value, done: true };
	}

	async return(): Promise<IteratorResult<Safe<A, never>, A>> {
		return { value: this.value, done: true };
	}
}

class PureIterator<A> implements Iterator<Safe<A, never>, A, any> {
	constructor(private readonly value: A) {}

	next(): IteratorResult<Safe<A, never>, A> {
		return { value: this.value, done: true };
	}

	return(): IteratorResult<Safe<A, never>, A> {
		return { value: this.value, done: true };
	}
}

const isGeneratorFunction = (fn: unknown): boolean => {
	const tag = Object.prototype.toString.call(fn);
	return tag === "[object GeneratorFunction]" || tag === "[object AsyncGeneratorFunction]";
};

export const sealedSafe = <A, E>(
	body: (ctx: Ctx) => Outcome<A, E> | Promise<Outcome<A, E>>,
): Safe<A, E> => {
	const safe = new Safe(body);
	safe.sealed = true;
	return safe;
};

class FastCall<A, E> {
	constructor(
		readonly pending: PromiseLike<A>,
		readonly onReject: (error: unknown) => Outcome<A, E>,
	) {}
}

const isFastCall = (value: unknown): value is FastCall<any, any> => value instanceof FastCall;

const rejectOutcome = <E>(error: unknown, mapErr?: (thrown: unknown) => E): Outcome<never, E> => {
	try {
		return mapErr === undefined ? Outcome.die(error) : Outcome.fail(mapErr(error));
	} catch (defect) {
		return Outcome.die(defect);
	}
};

type BodyResult<A, E> = Outcome<A, E> | Promise<Outcome<A, E>> | FastCall<A, E>;

const NO_BODY = (): Outcome<never, never> =>
	Outcome.die(new TypeError("safe-ts: this Safe has no body"));

const callThrown = <E>(thrown: unknown, mapErr?: (thrown: unknown) => E): Outcome<never, E> => {
	try {
		return mapErr === undefined ? Outcome.die(thrown) : Outcome.fail(mapErr(thrown));
	} catch (defect) {
		return Outcome.die(defect);
	}
};

const invokeCall = <A, E>(
	fn: (scheduler: Scheduler) => A | PromiseLike<A>,
	mapErr: ((thrown: unknown) => E) | undefined,
	signal: AbortSignal,
	clock: Clock,
	deferInterrupt: boolean,
): BodyResult<Awaited<A>, E> => {
	if (signal === NEVER_ABORTED) {
		const scheduler = foreverScheduler(clock);
		let result: A | PromiseLike<A>;
		let async: boolean;
		try {
			result = fn(scheduler);
			async = isThenable(result);
		} catch (thrown) {
			return callThrown(thrown, mapErr);
		}
		if (!async) return Outcome.succeed(result as Awaited<A>);
		return new FastCall<Awaited<A>, E>(result as PromiseLike<Awaited<A>>, (error) =>
			rejectOutcome(error, mapErr),
		) as unknown as FastCall<Awaited<A>, E>;
	}
	const scheduler = new CallScheduler(signal, clock, deferInterrupt);
	let result: A | PromiseLike<A>;
	let async: boolean;
	try {
		result = fn(scheduler);
		async = isThenable(result);
	} catch (thrown) {
		return scheduler.finish(callThrown(thrown, mapErr));
	}
	if (!async) return scheduler.finish(Outcome.succeed(result as Awaited<A>));
	return scheduler.settlePending(result as PromiseLike<Awaited<A>>, (settled) =>
		fromSettled(settled, mapErr),
	);
};

const runBody = <A, E>(safe: Safe<A, E>, ctx: Ctx): BodyResult<A, E> => {
	if (ctx.signal.aborted) return Outcome.interrupt();
	try {
		return safe[RUN](ctx);
	} catch (defect) {
		return Outcome.die(defect);
	}
};

const fastToOutcome = (fast: FastCall<any, any>): Promise<Outcome<any, any>> =>
	Promise.resolve(fast.pending).then(
		(value) => Outcome.succeed(value),
		(error) => fast.onReject(error),
	);

export const execDirect = <A, E>(
	safe: Safe<A, E>,
	ctx: Ctx,
): Outcome<A, E> | Promise<Outcome<A, E>> => {
	const fn = safe[FN];
	if (fn === undefined) return exec(safe, ctx);
	if (ctx.signal.aborted) return Outcome.interrupt();
	const mapErr = safe[MAP_ERR];
	if (ctx.signal === NEVER_ABORTED && ctx.clock === Clocks.real) {
		let result: unknown;
		let async: boolean;
		try {
			result = fn(REAL_FOREVER);
			async = isThenable(result);
		} catch (thrown) {
			return callThrown(thrown, mapErr) as Outcome<A, E>;
		}
		if (!async) return Outcome.succeed(result as A);
		return fastToOutcome(
			new FastCall(result as PromiseLike<A>, (error) => rejectOutcome(error, mapErr)) as FastCall<
				A,
				E
			>,
		);
	}
	const direct = invokeCall(
		fn,
		mapErr,
		ctx.signal,
		ctx.clock,
		ctx.deferInterrupt === true,
	) as BodyResult<A, E>;
	if (isFastCall(direct)) return fastToOutcome(direct);
	return direct as Outcome<A, E> | Promise<Outcome<A, E>>;
};

export const exec = <A, E>(safe: Safe<A, E>, ctx: Ctx): Outcome<A, E> | Promise<Outcome<A, E>> => {
	const fn = safe[FN];
	if (fn !== undefined) {
		if (ctx.signal.aborted) return Outcome.interrupt();
		const direct = invokeCall(
			fn,
			safe[MAP_ERR],
			ctx.signal,
			ctx.clock,
			ctx.deferInterrupt === true,
		) as BodyResult<A, E>;
		if (isFastCall(direct)) return fastToOutcome(direct);
		return direct as Outcome<A, E> | Promise<Outcome<A, E>>;
	}
	const out = runBody(safe, ctx);
	if (isFastCall(out)) return fastToOutcome(out);
	if (!isThenable(out)) return out;
	return safe.sealed
		? out
		: out.then(
				(o) => o,
				(defect) => Outcome.die(defect),
			);
};

const fromSettled = <A, E>(
	settled: Outcome<A, unknown>,
	mapErr?: (thrown: unknown) => E,
): Outcome<A, E> => {
	switch (settled._tag) {
		case "success":
			return settled;
		case "fail":
			return mapErr === undefined
				? Outcome.die(settled.error)
				: Outcome.fail(mapErr(settled.error));
		case "die":
			return Outcome.die(settled.defect);
		case "interrupt":
			return Outcome.interrupt();
	}
};

export interface RunOptions {
	readonly signal?: AbortSignal;

	readonly clock?: Clock;
}

const NO_OPTIONS: RunOptions = {};

export const run = <A, E>(safe: Safe<A, E>, options: RunOptions = NO_OPTIONS): Promise<Outcome<A, E>> => {
	if (options.signal === undefined && options.clock === undefined) {
		const kind = (safe as { kind?: number }).kind;
		if (kind === 1) {
			return Promise.resolve(Outcome.succeed((safe as unknown as PureSafe<A>).value) as Outcome<A, E>);
		}
		if (kind === 2) {
			return Promise.resolve(Outcome.fail((safe as unknown as FailSafe<E>).error) as Outcome<A, E>);
		}
	}
	const fn = safe[FN];
	if (fn !== undefined && options.signal === undefined && options.clock === undefined) {
		const mapErr = safe[MAP_ERR];
		let result: unknown;
		let async: boolean;
		try {
			result = fn(REAL_FOREVER);
			async = isThenable(result);
		} catch (thrown) {
			return Promise.resolve(callThrown(thrown, mapErr) as Outcome<A, E>);
		}
		if (!async) return Promise.resolve(Outcome.succeed(result as Awaited<A>) as Outcome<A, E>);
		return Promise.resolve(result as PromiseLike<Awaited<A>>).then(
			(value) => Outcome.succeed(value) as Outcome<A, E>,
			(error) => rejectOutcome(error, mapErr) as Outcome<A, E>,
		);
	}
	const root = new Scope();
	const signal = options.signal ?? NEVER_ABORTED;

	const exit = exec(safe, {
		signal,
		restoreSignal: signal,
		deferInterrupt: undefined,
		scope: root,
		clock: options.clock ?? Clocks.real,
	});
	return isThenable(exit)
		? Promise.resolve(exit).then((o) => root.close(o))
		: Promise.resolve(root.close(exit));
};

export const runSync = <A, E>(safe: Safe<A, E>, options: RunOptions = NO_OPTIONS): Outcome<A, E> => {
	if (options.signal === undefined && options.clock === undefined) {
		const kind = (safe as { kind?: number }).kind;
		if (kind === 1) {
			return Outcome.succeed((safe as unknown as PureSafe<A>).value) as Outcome<A, E>;
		}
		if (kind === 2) return Outcome.fail((safe as unknown as FailSafe<E>).error) as Outcome<A, E>;
	}
	const fn = safe[FN];
	if (fn !== undefined && options.signal === undefined && options.clock === undefined) {
		let result: unknown;
		let async: boolean;
		try {
			result = fn(REAL_FOREVER);
			async = isThenable(result);
		} catch (thrown) {
			return callThrown(thrown, safe[MAP_ERR]) as Outcome<A, E>;
		}
		if (async) return asyncProgram();
		return Outcome.succeed(result as Awaited<A>) as Outcome<A, E>;
	}
	const root = new Scope();
	const signal = options.signal ?? NEVER_ABORTED;
	const exit = exec(safe, {
		signal,
		restoreSignal: signal,
		deferInterrupt: undefined,
		scope: root,
		clock: options.clock ?? Clocks.real,
	});
	if (isThenable(exit)) return asyncProgram();
	const closed = root.close(exit);
	return isThenable(closed) ? asyncProgram() : closed;
};

export const runSyncValue = <A, E>(safe: Safe<A, E>, options: RunOptions = NO_OPTIONS): A => {
	if (options === NO_OPTIONS || (options.signal === undefined && options.clock === undefined)) {
		const kind = (safe as { kind?: number }).kind;
		if (kind === 1) return (safe as unknown as PureSafe<A>).value;
		if (kind === 2) throw (safe as unknown as FailSafe<E>).error;
	}
	const outcome = runSync(safe, options);
	if (outcome._tag === "success") return outcome.value;
	return runFailure(outcome._tag === "fail" ? outcome.error : outcome);
};

const asyncProgram = (): never => {
	throw new TypeError("safe-ts: runSync got a program that went async; use Runtime.run");
};

export type Yieldable = Safe<any, any>;

export type YieldError<Y> = Y extends Safe<any, infer E> ? E : never;

export type AnyGenerator =
	| Generator<unknown, unknown, unknown>
	| AsyncGenerator<unknown, unknown, unknown>;

export const drive = (
	it: AnyGenerator,
	ctx: Ctx,
): Outcome<unknown, unknown> | Promise<Outcome<unknown, unknown>> => driveLoop(it, ctx, undefined);

const driveLoop = (
	it: AnyGenerator,
	ctx: Ctx,
	first: unknown,
): Outcome<unknown, unknown> | Promise<Outcome<unknown, unknown>> => {
	let input = first;
	for (;;) {
		if (ctx.signal.aborted) return close(it, Outcome.interrupt());

		const step = it.next(input);
		if (isThenable(step)) return driveFromStep(it, ctx, step);
		if (step.done) return Outcome.succeed(step.value);
		const resolved = resolveYield(step.value, ctx);
		if (isFastCall(resolved)) return driveFromFast(it, ctx, resolved);
		if (isThenable(resolved)) return driveFromYield(it, ctx, resolved);
		if (resolved._tag !== "success") return close(it, resolved);
		input = resolved.value;
	}
};

const driveResolved = (
	it: AnyGenerator,
	ctx: Ctx,
	first: Outcome<unknown, unknown>,
): Outcome<unknown, unknown> | Promise<Outcome<unknown, unknown>> => {
	let resolved = first;
	for (;;) {
		if (ctx.signal.aborted) return close(it, Outcome.interrupt());
		if (resolved._tag !== "success") return close(it, resolved);
		const step = it.next(resolved.value);
		if (isThenable(step)) return driveFromStep(it, ctx, step);
		if (step.done) return Outcome.succeed(step.value);
		const next = resolveYield(step.value, ctx);
		if (isFastCall(next)) return driveFromFast(it, ctx, next);
		if (isThenable(next)) return driveFromYield(it, ctx, next);
		resolved = next;
	}
};

const driveFromStep = (
	it: AnyGenerator,
	ctx: Ctx,
	pending: PromiseLike<IteratorResult<unknown, unknown>>,
): Promise<Outcome<unknown, unknown>> =>
	Promise.resolve(pending).then(
		(step) => {
			if (step.done) return Outcome.succeed(step.value);
			const resolved = resolveYield(step.value, ctx);
			if (isFastCall(resolved)) return driveFromFast(it, ctx, resolved);
			return isThenable(resolved)
				? driveFromYield(it, ctx, resolved)
				: driveResolved(it, ctx, resolved);
		},

		(defect) => Outcome.die(defect),
	);

const driveFromFast = (
	it: AnyGenerator,
	ctx: Ctx,
	fast: FastCall<any, any>,
): Promise<Outcome<unknown, unknown>> =>
	Promise.resolve(fast.pending).then(
		(value) => driveLoop(it, ctx, value),
		(error) => driveResolved(it, ctx, fast.onReject(error)),
	);

const driveFromYield = (
	it: AnyGenerator,
	ctx: Ctx,
	pending: PromiseLike<Outcome<unknown, unknown>>,
): Promise<Outcome<unknown, unknown>> =>
	Promise.resolve(pending).then(
		(resolved) => driveResolved(it, ctx, resolved),
		(defect) => Outcome.die(defect),
	);

const close = (
	it: AnyGenerator,
	outcome: Outcome<unknown, unknown>,
): Outcome<unknown, unknown> | Promise<Outcome<unknown, unknown>> => {
	let defect: { readonly value: unknown } | undefined;
	for (;;) {
		let closed: IteratorResult<unknown, unknown>;
		try {
			closed = it.return(undefined) as IteratorResult<unknown, unknown>;
		} catch (thrown) {
			defect ??= { value: thrown };
			break;
		}
		if (isThenable(closed)) return closeAsync(it, outcome, defect);
		if (closed.done) break;
	}
	return closedOutcome(outcome, defect);
};

const closeAsync = async (
	it: AnyGenerator,
	outcome: Outcome<unknown, unknown>,
	defect: { readonly value: unknown } | undefined,
): Promise<Outcome<unknown, unknown>> => {
	for (;;) {
		try {
			const closed = await it.return(undefined);
			if (closed.done) break;
		} catch (thrown) {
			defect ??= { value: thrown };
			break;
		}
	}
	return closedOutcome(outcome, defect);
};

const closedOutcome = (
	outcome: Outcome<unknown, unknown>,
	defect: { readonly value: unknown } | undefined,
): Outcome<unknown, unknown> =>
	defect !== undefined && outcome._tag === "success" ? Outcome.die(defect.value) : outcome;

const resolveYield = (y: unknown, ctx: Ctx): BodyResult<unknown, unknown> => {
	if (isSafeLike(y)) return runBody(y as Safe<unknown, unknown>, ctx);
	return Outcome.die(new TypeError("safe-ts: Safe.try yielded a value that is not yieldable"));
};
