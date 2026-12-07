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

/** The one runner a `useSafe` returns: read the mount, ask its two projections, start it. */
export interface SafeRunner<A, E> {
	get(): Mount<A, E>;
	pending(): boolean;
	error(): E | undefined;
	run(): void;
}

/** What a `useSafe` takes: the program, its continuation, and whether inputs re-run it. */
export interface UseSafeOptions<A, E> {
	fn: () => Safe<A, E>;
	onSettle?: (mount: Mount<A, E>) => void;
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

/**
 * One `Safe` program per call site — a field's validator or a submit's `Safe.try` generator.
 * A settled mount cannot be read synchronously after `run()` (the task settles a microtask
 * later, `signal.ts:307`), so the continuation is the `onSettle` callback, never a
 * synchronous read. `onSettle` fires on every terminal settle — success, fail, die —
 * including the runs `auto` triggers when its tracked inputs change.
 */
export function useSafe<A, E>(options: UseSafeOptions<A, E>): SafeRunner<A, E> {
	const source = task(options.fn);
	const cell = signal<Mount<A, E>>(source.peek());
	const stop = source.subscribe((mount) => {
		cell.set(mount);
		if (mount._tag === "success" || mount._tag === "fail" || mount._tag === "die") {
			options.onSettle?.(mount);
		}
	});
	cleanup(stop);
	if (options.auto === true) {
		effect(() => {
			options.fn();
			source.call();
		});
	}
	return {
		get() {
			return cell();
		},
		pending() {
			return cell()._tag === "pending";
		},
		error() {
			const mount = cell();
			return mount._tag === "fail" ? mount.error : undefined;
		},
		run() {
			source.call();
		},
	};
}
