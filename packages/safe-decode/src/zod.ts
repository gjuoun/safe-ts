import { Safe as CoreSafe, Errors } from "@gjuoun/safe-ts";
import type { z } from "zod";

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

const zod =
	<A>(schema: z.ZodType<A>) =>
	(input: unknown): Safe<A, ZodInvalid> =>
		CoreSafe.call(() => schema.safeParse(input)).flatMap((result) =>
			result.success
				? CoreSafe.ok(result.data)
				: CoreSafe.err(ZodInvalid(messageOf(result.error), result.error)),
		);

declare module "@gjuoun/safe-ts" {
	interface SafeStatics {
		readonly zod: typeof zod;
	}
}

export const Safe = Object.assign(CoreSafe, { zod });

export type Safe<A, E> = CoreSafe<A, E>;
