import type { Mount, Outcome, Safe } from "@gjuoun/safe-ts";
import { Runtime, task } from "@gjuoun/safe-ts";
import { cleanup, effect, signal } from "nsh";

export interface Runner<A, E> {
	get(): Mount<A, E>;
	run(): void;
}

export interface SafeOptions {
	auto?: boolean;
}

/** What a check reads as on screen: the four states a field shows for its own validation. */
export interface CheckState<A, E> {
	readonly status: "initial" | "pending" | "ok" | "error";
	readonly value: A | undefined;
	readonly error: E | undefined;
}

const EMPTY: CheckState<never, never> = { status: "initial", value: undefined, error: undefined };

/** A `Mount` as the state a field paints: not run yet, checking, ok, or the reason it failed. */
export function checkState<A, E>(mount: Mount<A, E>): CheckState<A, E> {
	switch (mount._tag) {
		case "success":
			return { status: "ok", value: mount.value, error: undefined };
		case "fail":
			return { status: "error", value: undefined, error: mount.error };
		case "die":
			return { status: "error", value: undefined, error: undefined };
		case "pending":
			return { status: "pending", value: undefined, error: undefined };
		default:
			return EMPTY;
	}
}

/** A pure `Safe`'s outcome right now: the submit decision for validation with no work to cancel. */
export const outcomeOf = <A, E>(safe: Safe<A, E>): Outcome<A, E> => Runtime.runSync(safe);

export function useSafe<A, E>(build: () => Safe<A, E>, options?: SafeOptions): Runner<A, E> {
	const source = task(build);
	const cell = signal<Mount<A, E>>(source.peek());
	const stop = source.subscribe((mount) => cell.set(mount));
	cleanup(stop);
	if (options?.auto === true) {
		effect(() => {
			build();
			source.call();
		});
	}
	return {
		get() {
			return cell();
		},
		run() {
			source.call();
		},
	};
}
