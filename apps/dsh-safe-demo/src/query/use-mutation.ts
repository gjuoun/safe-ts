import type { Safe } from "@gjuoun/safe-ts";
import { type Mount, task } from "@gjuoun/safe-ui";
import { cleanup, type Signal, signal } from "nsh";

export interface MutationOptions<A, E, V> {
	readonly onSuccess?: (data: A, vars: V) => void;
	readonly onError?: (error: E, vars: V) => void;
}

/** One run of a `Safe` program, with the states a form's submit button needs. */
export interface Mutation<A, E, V> {
	pending(): boolean;
	/** The last failure, until the next run settles. */
	error(): E | undefined;
	data(): A | undefined;
	mutate(vars: V): void;
	reset(): void;
}

export function useMutation<A, E, V>(
	run: (vars: V) => Safe<A, E>,
	options?: MutationOptions<A, E, V>,
): Mutation<A, E, V> {
	const source = task(run);
	const state: Signal<Mount<A, E>> = signal<Mount<A, E>>(source.peek());
	let last: V | undefined;

	const stop = source.subscribe((mount) => {
		state.set(mount);
		if (mount._tag === "success" && last !== undefined) options?.onSuccess?.(mount.value, last);
		if (mount._tag === "fail" && last !== undefined) options?.onError?.(mount.error, last);
	});
	cleanup(stop);

	const read = (): Mount<A, E> => state();
	return {
		pending: () => read()._tag === "pending",
		error: () => {
			const mount = read();
			return mount._tag === "fail" ? mount.error : undefined;
		},
		data: () => {
			const mount = read();
			return mount._tag === "success" ? mount.value : undefined;
		},
		mutate: (vars) => {
			last = vars;
			source.call(vars);
		},
		reset: () => {
			last = undefined;
			state.set({ _tag: "initial" });
		},
	};
}
