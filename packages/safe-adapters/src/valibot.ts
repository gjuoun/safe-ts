import * as SafeCore from "@gjuoun/safe-ts";
import { Errors } from "@gjuoun/safe-ts";
import * as v from "valibot";
import { type Decoded, decode } from "./decode.ts";

const ValibotInvalidError = Errors.define({
	ValibotInvalid: (message: string, raw: readonly v.BaseIssue<unknown>[]) => ({ message, raw }),
});

export const ValibotInvalid = ValibotInvalidError.ValibotInvalid;
export type ValibotInvalid = ReturnType<typeof ValibotInvalidError.ValibotInvalid>;

const messageOf = (issues: readonly v.BaseIssue<unknown>[]): string =>
	issues
		.map((issue) => {
			const path = (issue.path ?? []).map((part) => part.key).join(".");
			return path === "" ? `<input>: ${issue.message}` : `${path}: ${issue.message}`;
		})
		.join("; ");

const valibot = <A>(schema: v.GenericSchema<unknown, A> | v.GenericSchemaAsync<unknown, A>) => {
	const toDecoded = (
		result: v.SafeParseResult<typeof schema>,
	): Decoded<A, readonly v.BaseIssue<unknown>[]> =>
		result.success ? { ok: true, value: result.output } : { ok: false, issues: result.issues };

	return decode<A, readonly v.BaseIssue<unknown>[], ValibotInvalid>(
		(input) =>
			schema.async
				? v.safeParseAsync(schema, input).then(toDecoded)
				: toDecoded(v.safeParse(schema, input)),
		messageOf,
		ValibotInvalid,
	);
};

declare module "@gjuoun/safe-ts" {
	interface SafeStatics {
		valibot: typeof valibot;
	}
}

export const Safe = Object.assign(SafeCore.Safe, { valibot });
