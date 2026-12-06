import { expect, open, test } from "nsh/test";

const OBJECTS = "https://api.restful-api.dev/objects";
const BOARD_ROUTE = `GET ${OBJECTS}/board-1`;
const SAVE_ROUTE = `PUT ${OBJECTS}/board-1`;
const BOARD_KEY = "dsh-safe-demo:board-id";

const products = [
	{ id: "p1", name: "Blue Dream shrimp", price: 6.5, stock: 24, category: "shrimp" },
];

const board = (list: typeof products) => ({
	id: "board-1",
	name: "Shrimp Lover catalog",
	data: { currency: "CAD", products: list },
});

const seeded = { [BOARD_KEY]: "board-1" };

/** Remembers what a PUT wrote, so the catalog refetch after publishing returns it. */
const shop = (save: { status?: number } = {}) => {
	let current: typeof products = products;
	return {
		[BOARD_ROUTE]: () => ({ body: board(current), delay: 20 }),
		[SAVE_ROUTE]: (request: { body?: string | null }) => {
			const body = JSON.parse(request.body ?? "{}");
			current = body.data?.products ?? current;
			return { status: save.status ?? 200, body: board(current) };
		},
	};
};

test("a field validates on blur", async () => {
	const app = await open("./App.tsx", { clock: {}, storage: seeded, network: shop() });

	await app.waitFor("text:Blue Dream shrimp");
	await app.press("label:New product");
	await app.waitFor("text:Add to catalog");

	await app.type("id:name", "ab");
	await app.type("id:price", "0");
	await app.submit("id:price");
	await app.waitFor("text:at least 3 characters");
	await app.waitFor("text:a price above 0");

	await app.clear("id:name");
	await app.type("id:name", "Tangerine tiger");
	await app.clear("id:price");
	await app.type("id:price", "12.5");
	await app.submit("id:price");
	await app.waitFor("text:Name looks good");
	await app.waitFor("text:Price looks good");
});

test("a rejected publish keeps the draft and says why", async () => {
	const app = await open("./App.tsx", {
		clock: {},
		storage: seeded,
		network: shop({ status: 422 }),
	});

	await app.waitFor("text:Blue Dream shrimp");
	await app.press("label:New product");
	await app.type("id:name", "Rejected product");
	await app.type("id:price", "9");
	await app.press("Add to catalog");

	await app.waitUntil(() => app.texts().some((text) => text.includes("422")), {
		timeout: 5000,
	});
	expect(app.value("id:name")).toBe("Rejected product");
});

test("a published product is on the shelf after the refetch", async () => {
	const app = await open("./App.tsx", { clock: {}, storage: seeded, network: shop() });

	await app.waitFor("text:Blue Dream shrimp");
	await app.press("label:New product");
	await app.type("id:name", "Tangerine tiger");
	await app.type("id:price", "12.5");
	await app.press("Add to catalog");

	await app.waitUntil(() => app.requests().some((request) => request.method === "PUT"), {
		timeout: 5000,
	});
	const put = app.requests().find((request) => request.method === "PUT");
	expect(put?.body ?? "").toContain("Tangerine tiger");

	// the catalog refetches on return and the server now has the product
	await app.waitFor("text:Tangerine tiger");
	await app.waitUntil(() => app.requests().filter((r) => r.method === "GET").length >= 2, {
		timeout: 5000,
	});
});
