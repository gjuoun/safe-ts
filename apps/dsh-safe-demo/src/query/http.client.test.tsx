import { Runtime, type Safe } from "@gjuoun/safe-ts";
import { expect, test } from "nsh/test";
import { createHttpClient, type HttpError } from "./http.client";

interface BoardBody {
	readonly id: string;
	readonly data: { readonly version: number };
}

interface Recorded {
	readonly url: string;
	readonly init: RequestInit | undefined;
}

const recordingFetch = (responder: (url: string) => Response) => {
	const calls: Recorded[] = [];
	const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
		const url = String(input);
		calls.push({ url, init });
		return responder(url);
	}) as typeof fetch;
	return { fetchImpl, calls };
};

const jsonResponse = (body: unknown, status = 200): Response =>
	new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

async function failureOf<A>(safe: Safe<A, HttpError>): Promise<HttpError> {
	const exit = await Runtime.run(safe);
	if (exit._tag === "fail") return exit.error;
	throw new Error(`expected a failure, got ${exit._tag}`);
}

test("get returns the decoded body", async () => {
	const { fetchImpl } = recordingFetch(() => jsonResponse({ id: "board-1", data: { version: 2 } }));
	const client = createHttpClient({ baseUrl: "http://127.0.0.1:8788", fetchImpl });
	const exit = await Runtime.run(client.get<BoardBody>("/objects/board-1"));
	expect(exit._tag).toBe("success");
	if (exit._tag !== "success") return;
	expect(exit.value.data.version).toBe(2);
});

test("a 409 is a conflict that names the resource, not the collection", async () => {
	const { fetchImpl } = recordingFetch(() => new Response(null, { status: 409 }));
	const client = createHttpClient({ baseUrl: "http://127.0.0.1:8788", fetchImpl });
	const failure = await failureOf(
		client.put<BoardBody>("/objects/board-1", {}, { "if-match": '"3"' }),
	);
	expect(failure).toEqual({
		kind: "conflict",
		url: "http://127.0.0.1:8788/objects/board-1",
		status: 409,
		message: "Someone else changed the board before this save.",
	});

	// The factory picks the line by status: a 428 (no version named) is still a conflict.
	const unnamed = recordingFetch(() => new Response(null, { status: 428 }));
	const other = await failureOf(
		createHttpClient({ baseUrl: "http://127.0.0.1:8788", fetchImpl: unnamed.fetchImpl }).get(
			"/objects/board-1",
		),
	);
	expect(other).toEqual({
		kind: "conflict",
		url: "http://127.0.0.1:8788/objects/board-1",
		status: 428,
		message: "The board changed before it was saved.",
	});
});

test("a 500 is an http failure carrying its status", async () => {
	const { fetchImpl } = recordingFetch(() => new Response(null, { status: 500 }));
	const client = createHttpClient({ baseUrl: "http://127.0.0.1:8788", fetchImpl });
	expect(await failureOf(client.get("/objects/board-1"))).toEqual({
		kind: "http",
		url: "http://127.0.0.1:8788/objects/board-1",
		status: 500,
		message: "The server answered 500.",
	});
});

test("a transport throw is a network failure naming the url", async () => {
	const { fetchImpl } = recordingFetch(() => {
		throw new TypeError("connection refused");
	});
	const client = createHttpClient({ baseUrl: "http://127.0.0.1:8788", fetchImpl });
	expect(await failureOf(client.get("/objects/board-1"))).toEqual({
		kind: "network",
		url: "http://127.0.0.1:8788/objects/board-1",
		// The line a screen shows; the raw diagnostic is kept for logs, never displayed.
		message: "could not reach 127.0.0.1:8788",
		cause: "connection refused",
	});
});

test("post sends a json body under the default content-type", async () => {
	const { fetchImpl, calls } = recordingFetch(() => jsonResponse({ id: "board-1" }, 201));
	const client = createHttpClient({ baseUrl: "http://127.0.0.1:8788", fetchImpl });
	await Runtime.run(client.post("/objects", { data: { products: [] } }));
	const [call] = calls;
	expect(call?.init?.method).toBe("POST");
	expect(call?.init?.headers).toEqual({ "content-type": "application/json" });
	expect(call?.init?.body).toBe('{"data":{"products":[]}}');
});

test("put sends if-match beside the default header", async () => {
	const { fetchImpl, calls } = recordingFetch(() => jsonResponse({ id: "board-1" }));
	const client = createHttpClient({ baseUrl: "http://127.0.0.1:8788", fetchImpl });
	await Runtime.run(client.put("/objects/board-1", {}, { "if-match": '"2"' }));
	expect(calls[0]?.init?.headers).toEqual({
		"content-type": "application/json",
		"if-match": '"2"',
	});
});

test("a trailing slash on the base url does not double the path", async () => {
	const { fetchImpl, calls } = recordingFetch(() => jsonResponse({ id: "board-1" }));
	const client = createHttpClient({ baseUrl: "http://127.0.0.1:8788/", fetchImpl });
	await Runtime.run(client.get("/objects/board-1"));
	expect(calls[0]?.url).toBe("http://127.0.0.1:8788/objects/board-1");
});
