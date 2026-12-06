import { HTTPException } from "hono/http-exception";
import type { EnvelopeFailure, ErrorEnvelope, JsonResponse, StatusOf } from "../http/envelope.ts";
import { cast } from "../lib/cast.ts";
import { HttpError } from "./http.errors.ts";

type WireVariant = EnvelopeFailure[string];

function entryOf<F extends EnvelopeFailure>(failure: F): [string, WireVariant] {
	const [code] = Object.keys(failure);
	if (code === undefined) return ["UNKNOWN", { status: 500, message: "Unknown failure" }];

	return [code, cast<WireVariant>(failure[code])];
}

function envelopeOf<F extends EnvelopeFailure>(failure: F): ErrorEnvelope {
	const [code, { status, message, ...details }] = entryOf(failure);
	if (status >= 500) {
		console.error(`[${code}]`, details);
		return { success: false, error: { code, message } };
	}
	return {
		success: false,
		error: {
			code,
			message,
			...(Object.keys(details).length > 0 ? { details } : {}),
		},
	};
}

export class HttpFailure<F extends EnvelopeFailure = EnvelopeFailure> extends HTTPException {
	constructor(readonly failure: F) {
		const [, { status, message }] = entryOf(failure);
		super(status, { message, cause: failure });
	}

	static defect(defect: unknown): HttpFailure<EnvelopeFailure> {
		const cause =
			defect instanceof Error
				? defect.message
				: typeof defect === "object" && defect !== null && "message" in defect
					? String(defect.message)
					: String(defect);
		return new HttpFailure<EnvelopeFailure>(HttpError.INTERNAL_ERROR({ cause }));
	}

	override getResponse(): JsonResponse<ErrorEnvelope, StatusOf<F>> {
		const [, { status }] = entryOf(this.failure);

		return cast<JsonResponse<ErrorEnvelope, StatusOf<F>>>(
			Response.json(envelopeOf(this.failure), { status }),
		);
	}
}
