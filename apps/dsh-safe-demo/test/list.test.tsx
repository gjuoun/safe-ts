import { expect, open, test } from "nsh/test";
import { createFakeShop } from "../src/query/catalog/fake-shop";
import { SEED_PRODUCTS } from "../src/query/catalog/seed";
import {
	BOARD_ID,
	BOARD_KEY,
	BOARD_ROUTE,
	CATALOG_KEY,
	CREATE_ROUTE,
	catalogRoutes,
	OBJECTS,
	pick,
	seeded,
} from "./catalog-network";

const products = pick(0, 3);

test("the catalog loads once, and a pull refreshes it", async () => {
	const app = await open("../App.tsx", {
		clock: {},
		storage: seeded,
		network: catalogRoutes({ seed: products, readDelay: 40 }),
	});

	await app.waitFor("text:Blue Dream shrimp");
	expect(app.requests().length).toBe(1);

	await app.drag("id:catalog", { y: 240 });
	await app.waitUntil(() => app.requests().length === 2, { timeout: 5000 });
	await app.waitFor("text:Java moss");
});

test("a new install creates its board, remembers the id, then reads it", async () => {
	const app = await open("../App.tsx", {
		clock: {},
		network: catalogRoutes({ seed: products, readDelay: 20 }),
	});

	await app.waitFor("text:Blue Dream shrimp");
	const methods = app.requests().map((request) => request.method);
	expect(methods).toEqual(["POST", "GET"]);
	expect(app.storage()[BOARD_KEY]).toBe(BOARD_ID);
});

test("a failed load shows the error and Retry asks again", async () => {
	const app = await open("../App.tsx", {
		clock: {},
		storage: seeded,
		network: { [BOARD_ROUTE]: { error: "offline" } },
	});

	await app.waitFor("text:/could not reach/i");
	await app.press("Retry");
	await app.waitUntil(() => app.requests().length === 2, { timeout: 5000 });
});

test("a stored board id the server no longer has is replaced, not shown as an error", async () => {
	const shop = createFakeShop(SEED_PRODUCTS);
	const board = shop.create({ data: { products: [...SEED_PRODUCTS] } });

	const app = await open("../App.tsx", {
		clock: {},
		storage: { [BOARD_KEY]: "board-gone" },
		network: {
			[`GET ${OBJECTS}/board-gone`]: { status: 404 },
			[CREATE_ROUTE]: { body: { id: board.id } },
			[`GET ${OBJECTS}/${board.id}`]: { body: board },
		},
	});

	await app.waitFor("text:Blue Dream shrimp");
	expect(app.requests().map((request) => request.method)).toEqual(["GET", "POST", "GET"]);
	expect(app.storage()[BOARD_KEY]).toBe(board.id);
});

test("an empty board shows the empty state", async () => {
	const app = await open("../App.tsx", {
		clock: {},
		storage: seeded,
		network: catalogRoutes({ seed: [] }),
	});

	await app.waitFor("text:No products on the shelf yet");
});

test("a stored catalog paints before the delayed refetch lands", async () => {
	const app = await open("../App.tsx", {
		clock: {},
		storage: {
			[BOARD_KEY]: BOARD_ID,
			[CATALOG_KEY]: JSON.stringify({
				data: { id: BOARD_ID, version: 1, products },
				updatedAt: Date.now(),
			}),
		},
		network: catalogRoutes({ seed: products, readDelay: 2000 }),
	});

	await app.waitFor("text:Blue Dream shrimp");
	expect(app.texts()).not.toContain("Loading the catalog…");
	expect(app.requests().length).toBe(1);

	await app.clock?.runFor(2500);
	await app.waitUntil(() => app.requests().length >= 1, { timeout: 5000 });
	await app.waitFor("text:Blue Dream shrimp");
});
