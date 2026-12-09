import { Safe as CoreSafe, Errors } from "@gjuoun/safe-ts";
import type { Static, TSchema } from "@sinclair/typebox";
import type { ValueError } from "@sinclair/typebox/errors";
import { Value } from "@sinclair/typebox/value";

const TypeBoxInvalidError = Errors.define({
	TypeBoxInvalid: (message: string, raw: readonly ValueError[]) => ({ message, raw }),
});

export const TypeBoxInvalid = TypeBoxInvalidError.TypeBoxInvalid;
export type TypeBoxInvalid = ReturnType<typeof TypeBoxInvalidError.TypeBoxInvalid>;

const messageOf = (errors: readonly ValueError[]): string =>
	errors
		.map((error) =>
			error.path === "" ? `<input>: ${error.message}` : `${error.path}: ${error.message}`,
		)
		.join("; ");

const typebox =
	<S extends TSchema>(schema: S) =>
	(input: unknown): Safe<Static<S>, TypeBoxInvalid> =>
		CoreSafe.call(() => [...Value.Errors(schema, input)]).flatMap((errors) =>
			errors.length === 0
				? CoreSafe.ok(Value.Decode(schema, input))
				: CoreSafe.err(TypeBoxInvalid(messageOf(errors), errors)),
		);

declare module "@gjuoun/safe-ts" {
	interface SafeStatics {
		readonly typebox: typeof typebox;
	}
}

export const Safe = Object.assign(CoreSafe, { typebox });

export type Safe<A, E> = CoreSafe<A, E>;
