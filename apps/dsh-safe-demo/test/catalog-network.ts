import type { StubRequest, StubResponse } from "nsh/test";
import { CATALOG_BASE } from "../src/config";
import { createFakeShop } from "../src/query/catalog/fake-shop";
import { SEED_PRODUCTS } from "../src/query/catalog/seed";
import type { Product } from "../src/query/catalog/types";

/** The routes every test stubs `fetch` with — one table, derived from one fake shop. */
export const OBJECTS = `${CATALOG_BASE}/objects`;
export const BOARD_ID = "board-1";
export const BOARD_ROUTE = `GET ${OBJECTS}/${BOARD_ID}`;
export const CREATE_ROUTE = `POST ${OBJECTS}`;

export const BOARD_KEY = "dsh-safe-demo:board-id";
export const CATALOG_KEY = `q:${JSON.stringify(["catalog"])}`;

/** A prior install: the board id is already in storage. */
export const seeded: Record<string, string> = { [BOARD_KEY]: BOARD_ID };

/** The canonical shelf, by index: 0 Blue Dream, 1 Crystal Red, 2 Amano, 3 Java moss, 4 Bucephalandra. */
export const pick = (...indexes: number[]): Product[] =>
	indexes.map((index) => SEED_PRODUCTS[index]).filter((product) => product !== undefined);

export interface Scenario {
	/** The products the board starts with. An empty list makes the empty-state screen. */
	readonly seed: readonly Product[];
	/** Answer a write with this status instead of applying it. */
	readonly save?: { readonly status: number };
	/** What the server does to the products it stores — the write is the server's, not the caller's. */
	readonly transform?: (products: readonly Product[]) => readonly Product[];
	readonly readDelay?: number;
	readonly saveDelay?: number;
}

type Routes = Record<string, StubResponse | ((request: StubRequest) => StubResponse)>;

const isProductArray = (value: unknown): value is readonly Product[] => Array.isArray(value);

/** Rewrites the products a PUT carries, so a test can prove the screen shows the server's value. */
const transformed = (
	body: unknown,
	transform: (products: readonly Product[]) => readonly Product[],
): unknown => {
	if (typeof body !== "object" || body === null) return body;
	const data = Reflect.get(body, "data");
	if (typeof data !== "object" || data === null) return body;
	const products = Reflect.get(data, "products");
	if (!isProductArray(products)) return body;
	return { data: { products: transform(products) } };
};

/** The version a caller named, or the board's own when it named none (a caller with no copy). */
const preconditionOf = (request: StubRequest, current: number): string => {
	const headers = request.headers;
	const named = headers["if-match"] ?? headers["If-Match"];
	return named === undefined ? `"${current}"` : named;
};

/**
 * The stateful stub server: a PUT mutates what the next GET returns, so "the product is on the
 * shelf after the refetch" is a real round trip, and it enforces the same precondition the mock
 * backend does — a stale `If-Match` is a 409, a missing one a 428.
 */
export const catalogRoutes = (scenario: Scenario): Routes => {
	const shop = createFakeShop(scenario.seed);
	const created = shop.create({ data: { products: [...scenario.seed] } });
	const id = created.id;
	const readDelay = scenario.readDelay ?? 0;
	const saveDelay = scenario.saveDelay ?? 0;

	return {
		[CREATE_ROUTE]: { body: { id }, delay: readDelay },
		[`GET ${OBJECTS}/${id}`]: (): StubResponse => {
			const board = shop.load(id);
			if (board === undefined) return { status: 404, delay: readDelay };
			return { body: board, delay: readDelay };
		},
		[`PUT ${OBJECTS}/${id}`]: (request: StubRequest): StubResponse => {
			const status = scenario.save?.status ?? 200;
			if (status !== 200) return { status, body: { error: "rejected" }, delay: saveDelay };
			const body: unknown = JSON.parse(request.body ?? "{}");
			const current = shop.load(id);
			const written =
				scenario.transform === undefined ? body : transformed(body, scenario.transform);
			const result = shop.save(id, written, preconditionOf(request, current?.data.version ?? 1));
			if (!result.ok) return { status: result.status, delay: saveDelay };
			return { body: result.board, delay: saveDelay };
		},
	};
};
