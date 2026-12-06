import { Safe } from "@gjuoun/safe-ts";

/** Everything a request can fail with, and nothing else: the page renders every kind the same way. */
export type HttpError =
	| { readonly kind: "http"; readonly url: string; readonly status: number }
	/** The board moved on since it was read: 409 (stale version) or 428 (no version named). */
	| { readonly kind: "conflict"; readonly url: string; readonly status: number }
	| { readonly kind: "network"; readonly url: string; readonly message: string }
	| { readonly kind: "storage"; readonly message: string };

/** A non-2xx answer: `fetch` resolves those, so the app turns one into a failure itself. */
export class HttpStatus extends Error {
	readonly status: number;

	constructor(status: number) {
		super(`HTTP ${status}`);
		this.status = status;
	}
}

/** The one place a thrown request becomes an `HttpError`: 409/428 are conflicts, not plain HTTP. */
export const toHttpError = (url: string, thrown: unknown): HttpError =>
	thrown instanceof HttpStatus && (thrown.status === 409 || thrown.status === 428)
		? { kind: "conflict", url, status: thrown.status }
		: thrown instanceof HttpStatus
			? { kind: "http", url, status: thrown.status }
			: {
				kind: "network",
				url,
				message: thrown instanceof Error ? thrown.message : String(thrown),
			};

/** One JSON request: throws `HttpStatus` on a non-2xx answer, the request's own error otherwise. */
export const fetchJson = async <A>(
	url: string,
	init: RequestInit | undefined,
	signal: AbortSignal,
): Promise<A> => {
	const response = await fetch(url, { ...init, signal });
	if (!response.ok) throw new HttpStatus(response.status);
	return (await response.json()) as A;
};

const jsonBody = (method: string, body: unknown): RequestInit => ({
	method,
	headers: { "content-type": "application/json" },
	body: JSON.stringify(body),
});

/** One JSON GET as a `Safe`; the request's cancellation is the run's `Scheduler` signal. */
export const getJson = <A>(url: string): Safe<A, HttpError> =>
	Safe.call(
		(scheduler) => fetchJson<A>(url, undefined, scheduler.signal),
		(thrown) => toHttpError(url, thrown),
	);

export const postJson = <A>(url: string, body: unknown): Safe<A, HttpError> =>
	Safe.call(
		(scheduler) => fetchJson<A>(url, jsonBody("POST", body), scheduler.signal),
		(thrown) => toHttpError(url, thrown),
	);

export const putJson = <A>(url: string, body: unknown): Safe<A, HttpError> =>
	Safe.call(
		(scheduler) => fetchJson<A>(url, jsonBody("PUT", body), scheduler.signal),
		(thrown) => toHttpError(url, thrown),
	);

/** The one line a screen shows for a failure. */
export const describeError = (error: HttpError | undefined): string => {
	if (error === undefined) return "";
	if (error.kind === "conflict") {
		return error.status === 409
			? "Someone else changed the board before this save."
			: "The board changed before it was saved.";
	}
	if (error.kind === "http") return `The server answered ${error.status}.`;
	if (error.kind === "storage") return `The device refused to store it: ${error.message}`;
	return `The network failed: ${error.message}`;
};
