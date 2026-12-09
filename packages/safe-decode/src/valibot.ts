import { Safe as CoreSafe, Errors } from "@gjuoun/safe-ts";
import * as v from "valibot";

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

const valibot =
	<A>(schema: v.GenericSchema<unknown, A>) =>
	(input: unknown): Safe<A, ValibotInvalid> =>
		CoreSafe.call(() => v.safeParse(schema, input)).flatMap((result) =>
			result.success
				? CoreSafe.ok(result.output)
				: CoreSafe.err(ValibotInvalid(messageOf(result.issues), result.issues)),
		);

declare module "@gjuoun/safe-ts" {
	interface SafeStatics {
		readonly valibot: typeof valibot;
	}
}

export const Safe = Object.assign(CoreSafe, { valibot });

export type Safe<A, E> = CoreSafe<A, E>;
