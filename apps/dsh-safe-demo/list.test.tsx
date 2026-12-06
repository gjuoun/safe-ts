import { expect, open, test } from "nsh/test";

const OBJECTS = "https://api.restful-api.dev/objects";
const BOARD_ROUTE = `GET ${OBJECTS}/board-1`;
const CREATE_ROUTE = `POST ${OBJECTS}`;
const BOARD_KEY = "dsh-safe-demo:board-id";
const CATALOG_KEY = `q:${JSON.stringify(["catalog"])}`;

const products = [
	{ id: "p1", name: "Blue Dream shrimp", price: 6.5, stock: 24, category: "shrimp" },
	{ id: "p2", name: "Java moss", price: 7.5, stock: 30, category: "plant" },
];

const board = { id: "board-1", name: "Shrimp Lover catalog", data: { currency: "CAD", products } };

const seeded = { [BOARD_KEY]: "board-1" };

test("the catalog loads once, and a pull refreshes it", async () => {
	const app = await open("./App.tsx", {
		clock: {},
		storage: seeded,
		network: { [BOARD_ROUTE]: { body: board, delay: 40 } },
	});

	await app.waitFor("text:Blue Dream shrimp");
	expect(app.requests().length).toBe(1);

	await app.drag("id:catalog", { y: 240 });
	await app.waitUntil(() => app.requests().length === 2, { timeout: 5000 });
	await app.waitFor("text:Java moss");
});

test("a new install creates its board, remembers the id, then reads it", async () => {
	const app = await open("./App.tsx", {
		clock: {},
		network: {
			[CREATE_ROUTE]: { body: { id: "board-1" }, delay: 20 },
			[BOARD_ROUTE]: { body: board, delay: 20 },
		},
	});

	await app.waitFor("text:Blue Dream shrimp");
	const methods = app.requests().map((request) => request.method);
	expect(methods).toEqual(["POST", "GET"]);
	expect(app.storage()[BOARD_KEY]).toBe("board-1");
});

test("a failed load shows the error and Retry asks again", async () => {
	const app = await open("./App.tsx", {
		clock: {},
		storage: seeded,
		network: { [BOARD_ROUTE]: { error: "offline" } },
	});

	await app.waitFor("text:/network failed/i");
	await app.press("Retry");
	await app.waitUntil(() => app.requests().length === 2, { timeout: 5000 });
});

test("an empty board shows the empty state", async () => {
	const app = await open("./App.tsx", {
		clock: {},
		storage: seeded,
		network: { [BOARD_ROUTE]: { body: { ...board, data: { currency: "CAD", products: [] } } } },
	});

	await app.waitFor("text:No products on the shelf yet");
});

test("a stored catalog paints before the delayed refetch lands", async () => {
	const app = await open("./App.tsx", {
		clock: {},
		storage: {
			[BOARD_KEY]: "board-1",
			[CATALOG_KEY]: JSON.stringify({
				data: { id: "board-1", products },
				updatedAt: Date.now(),
			}),
		},
		network: { [BOARD_ROUTE]: { body: board, delay: 2000 } },
	});

	await app.waitFor("text:Blue Dream shrimp");
	expect(app.texts()).not.toContain("Loading the catalog…");
	expect(app.requests().length).toBe(1);

	await app.clock?.runFor(2500);
	await app.waitUntil(() => app.requests().length >= 1, { timeout: 5000 });
	await app.waitFor("text:Blue Dream shrimp");
});
