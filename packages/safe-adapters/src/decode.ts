import { Safe as CoreSafe } from "@gjuoun/safe-ts";

export type Decoded<A, I> =
	| { readonly ok: true; readonly value: A }
	| { readonly ok: false; readonly issues: I };

export const decode = <A, I, E>(
	run: (input: unknown) => Decoded<A, I> | PromiseLike<Decoded<A, I>>,
	message: (issues: I) => string,
	invalid: (message: string, issues: I) => E,
): ((input: unknown) => CoreSafe<A, E>) => {
	return (input) =>
		CoreSafe.call(() => run(input)).flatMap((parsed) =>
			parsed.ok
				? CoreSafe.ok(parsed.value)
				: CoreSafe.err(invalid(message(parsed.issues), parsed.issues)),
		);
};
