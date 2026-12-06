import { Safe } from "@gjuoun/safe-ts";

/** Everything a request can fail with, and nothing else: the page renders every kind the same way. */
export type HttpError =
	| { readonly kind: "http"; readonly url: string; readonly status: number }
	/** The board moved on since it was read: 409 (stale version) or 428 (no version named). */
	| { readonly kind: "conflict"; readonly url: string; readonly status: number }
	| { readonly kind: "network"; readonly url: string; readonly message: string };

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

/** The one place a status becomes a kind: 409/428 are conflicts, not plain HTTP. */
const classify = (url: string, status: number): HttpError =>
	status === 409 || status === 428
		? { kind: "conflict", url, status }
		: { kind: "http", url, status };

const network = (url: string, thrown: unknown): HttpError => ({
	kind: "network",
	url,
	message: messageOf(thrown),
});

/**
 * One JSON client for one host: the base URL, the transport and the default headers are taken
 * once in the constructor, so a caller names only the path it wants.
 */
export class HttpClient {
	readonly #baseUrl: string;
	readonly #fetch: typeof fetch;
	readonly #headers: Readonly<Record<string, string>>;

	constructor(options: HttpClientOptions) {
		this.#baseUrl = options.baseUrl.replace(/\/$/, "");
		this.#fetch = options.fetchImpl ?? fetch;
		this.#headers = options.headers ?? { "content-type": "application/json" };
	}

	get<A>(path: string): Safe<A, HttpError> {
		return this.#request<A>("GET", path);
	}

	post<A>(path: string, body: unknown): Safe<A, HttpError> {
		return this.#request<A>("POST", path, { body });
	}

	put<A>(
		path: string,
		body: unknown,
		headers?: Readonly<Record<string, string>>,
	): Safe<A, HttpError> {
		return this.#request<A>("PUT", path, { body, headers });
	}

	#request<A>(method: string, path: string, options: RequestOptions = {}): Safe<A, HttpError> {
		const fetchImpl = this.#fetch;
		const url = `${this.#baseUrl}${path}`;
		const init: RequestInit = {
			method,
			headers: { ...this.#headers, ...options.headers },
			...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
		};

		return Safe.try(function* () {
			const response = yield* Safe.call(
				(scheduler) => fetchImpl(url, { ...init, signal: scheduler.signal }),
				(thrown) => network(url, thrown),
			);
			if (!response.ok) return yield* Safe.err(classify(url, response.status));
			const body = yield* Safe.call(
				() => response.json(),
				(thrown) => network(url, thrown),
			);
			return body as A;
		});
	}
}
