import * as SafeCore from "@gjuoun/safe-ts";
import { Errors } from "@gjuoun/safe-ts";
import type { StaticDecode, TSchema } from "@sinclair/typebox";
import type { ValueError } from "@sinclair/typebox/errors";
import { Value } from "@sinclair/typebox/value";
import { decode } from "./decode.ts";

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

const typebox = <S extends TSchema>(schema: S) =>
	decode<StaticDecode<S>, readonly ValueError[], TypeBoxInvalid>(
		(input) => {
			const errors = [...Value.Errors(schema, input)];
			return errors.length === 0
				? { ok: true, value: Value.Decode(schema, input) }
				: { ok: false, issues: errors };
		},
		messageOf,
		TypeBoxInvalid,
	);

declare module "@gjuoun/safe-ts" {
	interface SafeStatics {
		typebox: typeof typebox;
	}
}

export const Safe = Object.assign(SafeCore.Safe, { typebox });
