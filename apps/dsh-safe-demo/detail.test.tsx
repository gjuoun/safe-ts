import { expect, open, test } from "nsh/test";

const OBJECTS = "https://api.restful-api.dev/objects";
const BOARD_ROUTE = `GET ${OBJECTS}/board-1`;
const SAVE_ROUTE = `PUT ${OBJECTS}/board-1`;
const CATALOG_KEY = `q:${JSON.stringify(["catalog"])}`;
const BOARD_KEY = "dsh-safe-demo:board-id";

const products = [
	{ id: "p1", name: "Blue Dream shrimp", price: 6.5, stock: 24, category: "shrimp" },
	{ id: "p2", name: "Java moss", price: 7.5, stock: 30, category: "plant" },
];

const board = (list: typeof products) => ({
	id: "board-1",
	name: "Shrimp Lover catalog",
	data: { currency: "CAD", products: list },
});

const seeded = { [BOARD_KEY]: "board-1" };

/** A stub server that remembers what a PUT wrote, so a later GET returns it. */
const shop = (
	mutate: (list: typeof products) => typeof products,
	save: { status?: number } = {},
) => {
	let current = products;
	return {
		[BOARD_ROUTE]: () => ({ body: board(current), delay: 20 }),
		[SAVE_ROUTE]: (request: { body?: string | null }) => {
			const body = JSON.parse(request.body ?? "{}");
			current = mutate(body.data?.products ?? current);
			return { status: save.status ?? 200, body: board(current), delay: 2000 };
		},
	};
};

test("a product press keeps its name, and the edit is optimistic", async () => {
	const app = await open("./App.tsx", {
		clock: {},
		storage: seeded,
		network: shop((list) => list),
	});

	await app.waitFor("text:Blue Dream shrimp");
	await app.press("text:Blue Dream shrimp");
	await app.waitFor("text:CA$6.50");

	await app.press("Edit name");
	await app.clear("id:product-name");
	await app.type("id:product-name", "Blue Dream shrimp XL");
	await app.press("Save");

	expect(app.value("id:product-name")).toBe("Blue Dream shrimp XL");
	const puts = app.requests().filter((request) => request.method === "PUT");
	expect(puts.length).toBe(1);
	expect(puts[0].body ?? "").toContain("Blue Dream shrimp XL");

	await app.clock?.runFor(2500);
	await app.waitFor("text:Blue Dream shrimp XL");
});

test("a rejected save reverts the name and says why", async () => {
	const app = await open("./App.tsx", {
		clock: {},
		storage: seeded,
		network: shop((list) => list, { status: 500 }),
	});

	await app.waitFor("text:Blue Dream shrimp");
	await app.press("text:Blue Dream shrimp");
	await app.waitFor("text:CA$6.50");

	await app.press("Edit name");
	await app.clear("id:product-name");
	await app.type("id:product-name", "Rejected name");
	await app.press("Save");

	await app.waitUntil(() => app.texts().some((text) => text.includes("500")), {
		timeout: 5000,
	});
	expect(app.value("id:product-name")).toBe("Rejected name");
	await app.press("Cancel");
	await app.waitFor("text:Blue Dream shrimp");
});

test("back returns to the catalog", async () => {
	const app = await open("./App.tsx", {
		clock: {},
		storage: seeded,
		network: shop((list) => list),
	});

	await app.waitFor("text:Blue Dream shrimp");
	await app.press("text:Blue Dream shrimp");
	await app.waitFor("text:CA$6.50");
	await app.press("label:Back");
	await app.waitFor("text:Java moss");
});
