import type { Mount, Safe } from "@gjuoun/safe-ts";
import { task } from "@gjuoun/safe-ts";
import { cleanup, effect, signal } from "nsh";

export interface Runner<A, E> {
	get(): Mount<A, E>;
	run(): void;
}

export interface SafeOptions {
	auto?: boolean;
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
