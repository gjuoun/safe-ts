import { expect, test } from "bun:test";
import { type App, createApp } from "../app.ts";
import { cast } from "../platform/lib/cast.ts";

const BOARD = {
	name: "Shrimp Lover catalog",
	data: {
		currency: "CAD",
		products: [{ id: "p1", name: "Blue Dream shrimp", price: 6.5, stock: 24, category: "shrimp" }],
	},
};

interface BoardBody {
	readonly id: string;
	readonly name: string;
	readonly data: {
		readonly version: number;
		readonly products: readonly { readonly id: string; readonly name: string }[];
	};
}

interface ErrorBody {
	readonly success: false;
	readonly error: { readonly code: string; readonly message: string };
}

const asJson = (body: unknown): RequestInit => ({
	method: "POST",
	headers: { "content-type": "application/json" },
	body: JSON.stringify(body),
});

const put = (body: unknown, ifMatch?: string): RequestInit => ({
	method: "PUT",
	headers: {
		"content-type": "application/json",
		...(ifMatch === undefined ? {} : { "if-match": `"${ifMatch}"` }),
	},
	body: JSON.stringify(body),
});

async function created(): Promise<{ app: App; id: string }> {
	const app = createApp();
	const response = await app.request("/objects", asJson(BOARD));
	const body = cast<BoardBody>(await response.json());
	return { app, id: body.id };
}

test("POST /objects creates the board at version 1", async () => {
	const app = createApp();
	const response = await app.request("/objects", asJson(BOARD));
	expect(response.status).toBe(201);
	const body = cast<BoardBody>(await response.json());
	expect(body.id).toBe("board-1");
	expect(body.data.version).toBe(1);
	expect(body.data.products.length).toBe(1);
});

test("GET /objects/{id} reads the board back", async () => {
	const { app, id } = await created();
	const response = await app.request(`/objects/${id}`);
	expect(response.status).toBe(200);
	const body = cast<BoardBody>(await response.json());
	expect(body.data.products[0]?.name).toBe("Blue Dream shrimp");
});

test("GET /objects/{missing} answers the 404 envelope", async () => {
	const { app } = await created();
	const response = await app.request("/objects/nope");
	expect(response.status).toBe(404);
	const body = cast<ErrorBody>(await response.json());
	expect(body.success).toBe(false);
	expect(body.error.code).toBe("OBJECT_NOT_FOUND");
});

test("PUT with a stale If-Match answers 409 while the first write bumps the version", async () => {
	const { app, id } = await created();
	const written = await app.request(`/objects/${id}`, put(BOARD, "1"));
	expect(written.status).toBe(200);
	expect(cast<BoardBody>(await written.json()).data.version).toBe(2);

	const stale = await app.request(`/objects/${id}`, put(BOARD, "1"));
	expect(stale.status).toBe(409);
	expect(cast<ErrorBody>(await stale.json()).error.code).toBe("PRECONDITION_FAILED");
});

test("the preflight for a json write is answered with the CORS headers", async () => {
	const app = createApp();
	const response = await app.request("/objects", {
		method: "OPTIONS",
		headers: {
			origin: "http://127.0.0.1:8790",
			"access-control-request-method": "POST",
			"access-control-request-headers": "content-type",
		},
	});
	expect(response.status).toBe(204);
	expect(response.headers.get("access-control-allow-origin")).toBe("*");
	expect(response.headers.get("access-control-allow-methods") ?? "").toContain("POST");
});

test("a cross-origin read carries the CORS header", async () => {
	const { app, id } = await created();
	const response = await app.request(`/objects/${id}`, {
		headers: { origin: "http://127.0.0.1:8790" },
	});
	expect(response.status).toBe(200);
	expect(response.headers.get("access-control-allow-origin")).toBe("*");
});

test("PUT with no If-Match answers 428", async () => {
	const { app, id } = await created();
	const response = await app.request(`/objects/${id}`, put(BOARD));
	expect(response.status).toBe(428);
	expect(cast<ErrorBody>(await response.json()).error.code).toBe("PRECONDITION_REQUIRED");
});
