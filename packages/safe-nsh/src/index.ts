/**
 * The NSH binding of safe-ts: a `Mount` painted as a host signal, and nothing else.
 *
 * `nsh` comes from the app that imports this package — the host provides `signal`, `effect` and
 * `cleanup`, plus `task`'s cancellation from the core. The public types below never mention a
 * host type: only `Safe` and `Mount`, so a consumer's declarations stay resolvable.
 */
import type { Mount } from "@gjuoun/safe-ts";
import { type Safe, task } from "@gjuoun/safe-ts";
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

/** A generator program's states, plus the one callback a settled run can reach. */
export interface GeneratorRunner<A, E> {
	get(): Mount<A, E>;
	pending(): boolean;
	error(): E | undefined;
	run(): void;
}

/**
 * One `Safe.try` program per submit — validation and the write in a single generator, where each
 * step is `yield*`. A settled mount cannot be read after `run()` (the task settles a microtask
 * later, `signal.ts:307`), so the continuation is the `onSettled` callback, never a synchronous
 * read: this runner deliberately has no `get()` on the settled state.
 */
export function useSafeT<A, E>(
	program: () => Safe<A, E>,
	onSettled: (mount: Mount<A, E>) => void,
): GeneratorRunner<A, E> {
	const source = task(program);
	const cell = signal<Mount<A, E>>(source.peek());
	const stop = source.subscribe((mount) => {
		cell.set(mount);
		if (mount._tag === "success" || mount._tag === "fail" || mount._tag === "die") {
			onSettled(mount);
		}
	});
	cleanup(stop);
	return {
		get: () => cell(),
		pending: () => cell()._tag === "pending",
		error: () => {
			const mount = cell();
			return mount._tag === "fail" ? mount.error : undefined;
		},
		run: () => source.call(),
	};
}
