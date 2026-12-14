import * as SafeCore from "@gjuoun/safe-ts";
import { Errors } from "@gjuoun/safe-ts";
import * as ark from "arktype";
import { decode } from "./decode.ts";

const ArkInvalidError = Errors.define({
	ArkInvalid: (message: string, raw: InstanceType<typeof ark.type.errors>) => ({ message, raw }),
});

export const ArkInvalid = ArkInvalidError.ArkInvalid;
export type ArkInvalid = ReturnType<typeof ArkInvalidError.ArkInvalid>;

export type ArkParse<A> = (input: unknown) => A | InstanceType<typeof ark.type.errors>;

const messageOf = (errors: InstanceType<typeof ark.type.errors>): string =>
	[...errors]
		.map((error) => {
			const path = error.path.join(".");
			return path === "" ? `<input>: ${error.message}` : `${path}: ${error.message}`;
		})
		.join("; ");

const arktype = <A>(schema: ArkParse<A>) =>
	decode<A, InstanceType<typeof ark.type.errors>, ArkInvalid>(
		(input) => {
			const out = schema(input);
			return out instanceof ark.type.errors ? { ok: false, issues: out } : { ok: true, value: out };
		},
		messageOf,
		ArkInvalid,
	);

declare module "@gjuoun/safe-ts" {
	interface SafeStatics {
		arktype: typeof arktype;
	}
}

export const Safe = Object.assign(SafeCore.Safe, { arktype });
