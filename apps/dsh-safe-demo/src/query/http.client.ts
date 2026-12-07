import { Safe } from "@gjuoun/safe-ts";

/**
 * Everything a request can fail with, and nothing else: the page renders every kind the same way,
 * and every kind already carries the one line it shows.
 */
export type HttpError =
	| {
			readonly kind: "http";
			readonly url: string;
			readonly status: number;
			readonly message: string;
	  }
	/** The board moved on since it was read: 409 (stale version) or 428 (no version named). */
	| {
			readonly kind: "conflict";
			readonly url: string;
			readonly status: number;
			readonly message: string;
	  }
	| {
			readonly kind: "network";
			readonly url: string;
			readonly message: string;
			/** The transport's own words: kept for logs, never put on screen. */
			readonly cause: string;
	  };

export interface HttpClientOptions {
	/** Where every path is rooted; a trailing slash is trimmed once, here. */
	readonly baseUrl: string;
	/** Injected in tests; the global fetch in production. */
	readonly fetchImpl?: typeof fetch;
	/** Sent with every request; a per-call header wins over one of these. */
	readonly headers?: Readonly<Record<string, string>>;
}

interface RequestOptions {
	readonly body?: unknown;
	readonly headers?: Readonly<Record<string, string>>;
}

const messageOf = (thrown: unknown): string =>
	thrown instanceof Error ? thrown.message : String(thrown);

const hostOf = (url: string): string => {
	try {
		return new URL(url).host;
	} catch {
		return url;
	}
};

/**
 * The line a screen shows for a conflict, minted once here: who moved first decides the words.
 * 409 is a board someone saved past us, 428 a save that named no version at all.
 */
export const conflictFailure = (url: string, status: number): HttpError => ({
	kind: "conflict",
	url,
	status,
	message:
		status === 409
			? "Someone else changed the board before this save."
			: "The board changed before it was saved.",
});

/** The line a screen shows for a server answer: the client's own failure, in words. */
export const httpFailure = (url: string, status: number): HttpError => ({
	kind: "http",
	url,
	status,
	message: `The server answered ${status}.`,
});

/** The line a screen shows when no host answered; what was thrown stays in `cause`. */
export const networkFailure = (url: string, thrown: unknown): HttpError => ({
	kind: "network",
	url,
	message: `could not reach ${hostOf(url)}`,
	cause: messageOf(thrown),
});

/** The one place a status becomes a kind: 409/428 are conflicts, not plain HTTP. */
const classify = (url: string, status: number): HttpError =>
	status === 409 || status === 428 ? conflictFailure(url, status) : httpFailure(url, status);

/** Registered, so two copies of this module still agree on identity. */
export const HTTP_CLIENT_TAG = Symbol.for("dsh.HttpClient");

/**
 * One JSON client for one host: the base URL, the transport and the default headers are captured
 * once in the factory, so a caller names only the path it wants.
 */
export const createHttpClient = (options: HttpClientOptions) => {
	const baseUrl = options.baseUrl.replace(/\/$/, "");
	const fetchImpl = options.fetchImpl ?? fetch;
	const headers = options.headers ?? { "content-type": "application/json" };

	const request = <A>(
		method: string,
		path: string,
		over: RequestOptions = {},
	): Safe<A, HttpError> => {
		const url = `${baseUrl}${path}`;
		const init: RequestInit = {
			method,
			headers: { ...headers, ...over.headers },
			...(over.body === undefined ? {} : { body: JSON.stringify(over.body) }),
		};

		return Safe.try(function* () {
			const response = yield* Safe.call(
				(scheduler) => fetchImpl(url, { ...init, signal: scheduler.signal }),
				(thrown) => networkFailure(url, thrown),
			);
			if (!response.ok) return yield* Safe.err(classify(url, response.status));
			const body = yield* Safe.call(
				() => response.json(),
				(thrown) => networkFailure(url, thrown),
			);
			return body as A;
		});
	};

	return {
		_tag: HTTP_CLIENT_TAG,
		get: <A>(path: string): Safe<A, HttpError> => request<A>("GET", path),
		post: <A>(path: string, body: unknown): Safe<A, HttpError> =>
			request<A>("POST", path, { body }),
		put: <A>(
			path: string,
			body: unknown,
			callHeaders?: Readonly<Record<string, string>>,
		): Safe<A, HttpError> => request<A>("PUT", path, { body, headers: callHeaders }),
	};
};

/** The client a caller holds: the factory's product, tag included. */
export type HttpClient = ReturnType<typeof createHttpClient>;
