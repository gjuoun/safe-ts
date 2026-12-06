import { Safe } from "@gjuoun/safe-ts";

/** Everything a request can fail with, and nothing else: the page renders both kinds the same way. */
export type HttpError =
	| { readonly kind: "http"; readonly url: string; readonly status: number }
	| { readonly kind: "network"; readonly url: string; readonly message: string };

/** A non-2xx answer: `fetch` resolves those, so the app turns one into a failure itself. */
class HttpStatus extends Error {
	readonly status: number;

	constructor(status: number) {
		super(`HTTP ${status}`);
		this.status = status;
	}
}

const toHttpError = (url: string, thrown: unknown): HttpError =>
	thrown instanceof HttpStatus
		? { kind: "http", url, status: thrown.status }
		: {
				kind: "network",
				url,
				message: thrown instanceof Error ? thrown.message : String(thrown),
			};

/** One JSON GET as a `Safe`: the request's own cancellation is the run's `Scheduler` signal. */
export const getJson = <A>(url: string): Safe<A, HttpError> =>
	Safe.call(
		async (scheduler) => {
			const response = await fetch(url, { signal: scheduler.signal });
			if (!response.ok) throw new HttpStatus(response.status);
			return (await response.json()) as A;
		},
		(thrown) => toHttpError(url, thrown),
	);

/** A POST of a JSON body, the same shape as `getJson`. */
export const postJson = <A>(url: string, body: unknown): Safe<A, HttpError> =>
	Safe.call(
		async (scheduler) => {
			const response = await fetch(url, {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify(body),
				signal: scheduler.signal,
			});
			if (!response.ok) throw new HttpStatus(response.status);
			return (await response.json()) as A;
		},
		(thrown) => toHttpError(url, thrown),
	);

/** The one line a screen shows for a failure. */
export const describeError = (error: HttpError | undefined): string => {
	if (error === undefined) return "";
	if (error.kind === "http") return `The server answered ${error.status}.`;
	return `The network failed: ${error.message}`;
};
