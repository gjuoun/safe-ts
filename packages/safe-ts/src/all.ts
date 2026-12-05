import { isThenable, Outcome } from "./outcome.ts";
import { deriveCtx, exec, NEVER_ABORTED, type Safe, sealedSafe } from "./safe.ts";

type AnySafe = Safe<any, any>;

export type AllA<T extends readonly AnySafe[]> = {
	[K in keyof T]: T[K] extends Safe<infer A, any> ? A : never;
};
export type AllE<T extends readonly AnySafe[]> = ErrOf<T[number]>;
type ErrOf<S> = S extends Safe<any, infer E> ? E : never;
export const all = <const T extends readonly AnySafe[]>(safes: T): Safe<AllA<T>, AllE<T>> =>
	sealedSafe<AllA<T>, AllE<T>>((ctx) => {
		const local = new AbortController();
		const child = deriveCtx(
			ctx,
			undefined,
			ctx.signal === NEVER_ABORTED ? local.signal : AbortSignal.any([ctx.signal, local.signal]),
		);
		const values: unknown[] = new Array(safes.length);
		let first: Outcome<never, AllE<T>> | undefined;
		let pending: Promise<unknown>[] | undefined;

		const note = (index: number) => (exit: Outcome<unknown, unknown>) => {
			if (exit._tag !== "success") {
				if (first === undefined) {
					first = exit as Outcome<never, AllE<T>>;
					local.abort();
				}
				return exit;
			}
			values[index] = (exit as { value: unknown }).value;
			return exit;
		};

		for (let i = 0; i < safes.length; i++) {
			const out = exec(safes[i] as AnySafe, child);
			if (isThenable(out)) {
				pending ??= [];
				pending.push(out.then(note(i), (defect) => note(i)(Outcome.die(defect))));
			} else if (out._tag !== "success") {
				if (first === undefined) {
					first = out as Outcome<never, AllE<T>>;
					local.abort();
				}
				break;
			} else {
				values[i] = (out as { value: unknown }).value;
			}
		}

		const collect = () => first ?? Outcome.succeed(values as AllA<T>);
		if (pending === undefined) return collect();
		return Promise.all(pending).then(collect);
	});

export type AllSettledA<T extends readonly AnySafe[]> = {
	readonly [K in keyof T]: Outcome<AllA<T>[K], T[K] extends Safe<any, infer E> ? E : never>;
};

export const allSettled = <const T extends readonly AnySafe[]>(
	safes: T,
): Safe<AllSettledA<T>, never> =>
	sealedSafe<AllSettledA<T>, never>((ctx) => {
		const exits = safes.map((safe) => {
			const out = exec(safe, ctx);
			return isThenable(out)
				? out.then(
						(e) => e,
						(defect) => Outcome.die(defect),
					)
				: out;
		});
		if (exits.every((exit) => !isThenable(exit))) {
			return Outcome.succeed(exits as unknown as AllSettledA<T>);
		}
		return Promise.all(exits).then((all) => Outcome.succeed(all as unknown as AllSettledA<T>));
	});
