import type { TypedResponse } from "hono/types";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { JSONParsed } from "hono/utils/types";

export type StatusOf<E> = E extends unknown
	? E[keyof E] extends { readonly status: infer S }
		? S
		: never
	: never;

export type EnvelopeFailure = Record<
	string,
	{ readonly status: ContentfulStatusCode; readonly message: string }
>;

export interface ErrorEnvelope {
	readonly success: false;
	readonly error: {
		readonly code: string;
		readonly message: string;
		readonly details?: Record<string, unknown>;
	};
}

export type JsonResponse<T, S extends ContentfulStatusCode> = Response &
	TypedResponse<JSONParsed<T>, S, "json">;
