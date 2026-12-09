import { Safe as CoreSafe, Errors } from "@gjuoun/safe-ts";
import { type as ark } from "arktype";
import { decode } from "./decode.ts";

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

const arktype = <A>(schema: ArkParse<A>) =>
	decode<A, InstanceType<typeof ark.errors>, ArkInvalid>(
		(input) => {
			const out = schema(input);
			return out instanceof ark.errors ? { ok: false, issues: out } : { ok: true, value: out };
		},
		messageOf,
		ArkInvalid,
	);

export const Safe = CoreSafe.extend(CoreSafe, { arktype });

export type Safe<A, E> = CoreSafe<A, E>;
