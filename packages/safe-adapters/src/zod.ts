import * as SafeCore from "@gjuoun/safe-ts";
import { Errors } from "@gjuoun/safe-ts";
import type { z } from "zod";
import { decode } from "./decode.ts";

const ZodInvalidError = Errors.define({
	ZodInvalid: (message: string, raw: z.ZodError) => ({ message, raw }),
});

export const ZodInvalid = ZodInvalidError.ZodInvalid;
export type ZodInvalid = ReturnType<typeof ZodInvalidError.ZodInvalid>;

const messageOf = (error: z.ZodError): string =>
	error.issues
		.map((issue) =>
			issue.path.length === 0
				? `<input>: ${issue.message}`
				: `${issue.path.join(".")}: ${issue.message}`,
		)
		.join("; ");

const zod = <A>(schema: z.ZodType<A>) =>
	decode<A, z.ZodError, ZodInvalid>(
		(input) => {
			const result = schema.safeParse(input);
			return result.success
				? { ok: true, value: result.data }
				: { ok: false, issues: result.error };
		},
		messageOf,
		ZodInvalid,
	);

declare module "@gjuoun/safe-ts" {
	interface SafeStatics {
		zod: typeof zod;
	}
}

export const Safe = Object.assign(SafeCore.Safe, { zod });
