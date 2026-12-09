import { Safe as CoreSafe, Errors } from "@gjuoun/safe-ts";
import { type as ark } from "arktype";

const ArkInvalidError = Errors.define({
	ArkInvalid: (message: string, raw: InstanceType<typeof ark.errors>) => ({ message, raw }),
});

export const ArkInvalid = ArkInvalidError.ArkInvalid;
export type ArkInvalid = ReturnType<typeof ArkInvalidError.ArkInvalid>;

export type ArkParse<A> = (input: unknown) => A | InstanceType<typeof ark.errors>;

const messageOf = (errors: InstanceType<typeof ark.errors>): string =>
	[...errors]
		.map((error) => {
			const path = error.path.join(".");
			return path === "" ? `<input>: ${error.message}` : `${path}: ${error.message}`;
		})
		.join("; ");

const arktype =
	<A>(schema: ArkParse<A>) =>
	(input: unknown): Safe<A, ArkInvalid> =>
		CoreSafe.call(() => schema(input)).flatMap((out) =>
			out instanceof ark.errors ? CoreSafe.err(ArkInvalid(messageOf(out), out)) : CoreSafe.ok(out),
		);

declare module "@gjuoun/safe-ts" {
	interface SafeStatics {
		readonly arktype: typeof arktype;
	}
}

export const Safe = Object.assign(CoreSafe, { arktype });

export type Safe<A, E> = CoreSafe<A, E>;
