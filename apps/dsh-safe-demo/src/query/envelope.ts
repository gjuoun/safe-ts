import { Errors, Safe } from "@gjuoun/safe-ts";
import { describeRefusal, type Refusal } from "./refusal";

/** What a persisted entry holds: the stored value, and the shape its writer tagged it with. */
export interface StoredEnvelope {
	readonly v: number;
	readonly data: unknown;
	readonly updatedAt: number;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null;

const EnvelopeInvalidError = Errors.define({
	EnvelopeInvalid: (issues: readonly Refusal[], message: string, raw: unknown) => ({
		issues,
		message,
		raw,
	}),
});

export const EnvelopeInvalid = EnvelopeInvalidError.EnvelopeInvalid;

export type EnvelopeInvalid = ReturnType<typeof EnvelopeInvalidError.EnvelopeInvalid>;

/** A hand-written decoder mints its own tag: there is no library to name, and the refused input is what it keeps. */
const refuse = <A>(issues: readonly Refusal[], raw: unknown): Safe<A, EnvelopeInvalid> =>
	Safe.err(EnvelopeInvalid(issues, describeRefusal(issues), raw));

/**
 * The read-time migration, in one function: a missing `v` reads as v1 and a missing `updatedAt`
 * as 0, so "what this build can read" is stated here instead of in the store's hand-rolled checks.
 */
export const decodeEnvelope = (input: unknown): Safe<StoredEnvelope, EnvelopeInvalid> => {
	if (!isRecord(input))
		return refuse([{ path: [], message: "Expected the stored envelope to be an object" }], input);
	if (!("data" in input))
		return refuse([{ path: ["data"], message: "Expected the stored value" }], input);
	const v = "v" in input ? input.v : 1;
	if (typeof v !== "number")
		return refuse(
			[{ path: ["v"], message: "Expected the envelope version to be a number" }],
			input,
		);
	const updatedAt = "updatedAt" in input ? input.updatedAt : 0;
	if (typeof updatedAt !== "number")
		return refuse([{ path: ["updatedAt"], message: "Expected updatedAt to be a number" }], input);
	return Safe.ok({ v, data: input.data, updatedAt });
};
