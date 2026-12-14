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

/**
 * The typed boundary `Response.json` cannot state: hono's phantom `_data/_status/_format` exist only
 * in the type, exactly as a hono context's own `c.json` declares them. The overload carries the
 * types; the implementation is the plain `Response.json` call, unchanged at runtime.
 */
export function jsonResponse<T, S extends ContentfulStatusCode>(
	body: T,
	status: number,
): JsonResponse<T, S>;
export function jsonResponse(body: unknown, status: number): Response {
	return Response.json(body, { status });
}
