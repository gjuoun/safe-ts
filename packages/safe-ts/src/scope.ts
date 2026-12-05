import { isThenable, Outcome } from "./outcome.ts";

export type Finalizer = (outcome: Outcome<unknown, unknown>) => void | PromiseLike<void>;

const settle = <A, E>(
	outcome: Outcome<A, E>,
	defect: { readonly value: unknown } | undefined,
): Outcome<A, E> =>
	defect !== undefined && outcome._tag === "success" ? Outcome.die(defect.value) : outcome;

export class Scope {
	#finalizers: Finalizer[] | undefined;
	#closed = false;

	get closed(): boolean {
		return this.#closed;
	}

	add(finalizer: Finalizer): void {
		if (this.#closed) throw new Error("safe-ts: finalizer added to a closed scope");
		const list = this.#finalizers;
		if (list === undefined) this.#finalizers = [finalizer];
		else list.push(finalizer);
	}

	close<A, E>(outcome: Outcome<A, E>): Outcome<A, E> | Promise<Outcome<A, E>> {
		if (this.#closed) return outcome;
		this.#closed = true;
		const finalizers = this.#finalizers;
		if (finalizers === undefined) return outcome;
		this.#finalizers = undefined;
		return runFrom(finalizers, finalizers.length - 1, outcome, undefined);
	}
}

const runFrom = <A, E>(
	finalizers: Finalizer[],
	at: number,
	outcome: Outcome<A, E>,
	defect: { readonly value: unknown } | undefined,
): Outcome<A, E> | Promise<Outcome<A, E>> => {
	let settled = defect;
	for (let i = at; i >= 0; i--) {
		let result: void | PromiseLike<void>;
		try {
			result = (finalizers[i] as Finalizer)(outcome);
		} catch (thrown) {
			settled ??= { value: thrown };
			continue;
		}
		if (isThenable(result)) return runAsync(finalizers, i - 1, outcome, settled, result);
	}
	return settle(outcome, settled);
};

const runAsync = async <A, E>(
	finalizers: Finalizer[],
	at: number,
	outcome: Outcome<A, E>,
	defect: { readonly value: unknown } | undefined,
	first: PromiseLike<void>,
): Promise<Outcome<A, E>> => {
	let settled = defect;
	let pending: void | PromiseLike<void> = first;
	for (let i = at; ; i--) {
		try {
			await pending;
		} catch (thrown) {
			settled ??= { value: thrown };
		}
		if (i < 0) break;
		pending = (finalizers[i] as Finalizer)(outcome);
	}
	return settle(outcome, settled);
};
