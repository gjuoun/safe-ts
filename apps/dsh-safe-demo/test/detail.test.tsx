import { expect, open, test } from "nsh/test";
import { catalogRoutes, pick, seeded } from "./catalog-network";

const products = pick(0, 3);

/** The shared stub server: a PUT mutates what the next GET returns. */
const shop = (save: { status?: number } = {}) =>
	catalogRoutes({
		seed: products,
		readDelay: 20,
		saveDelay: 2000,
		...(save.status === undefined ? {} : { save: { status: save.status } }),
	});

test("a product press keeps its name, and the edit is optimistic", async () => {
	const app = await open("../App.tsx", {
		clock: {},
		storage: seeded,
		network: shop(),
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
	const app = await open("../App.tsx", {
		clock: {},
		storage: seeded,
		network: shop({ status: 500 }),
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

test("a stale save says the board moved on, and the row goes back", async () => {
	const app = await open("../App.tsx", {
		clock: {},
		storage: seeded,
		network: shop({ status: 409 }),
	});

	await app.waitFor("text:Blue Dream shrimp");
	await app.press("text:Blue Dream shrimp");
	await app.waitFor("text:CA$6.50");

	await app.press("Edit name");
	await app.clear("id:product-name");
	await app.type("id:product-name", "Blue Dream shrimp XL");
	await app.press("Save");

	await app.waitFor("text:Someone else changed the board before this save.");
	await app.press("Cancel");
	await app.waitFor("text:Blue Dream shrimp");
});

test("a save lands on what the server kept, not on what the page sent", async () => {
	const app = await open("../App.tsx", {
		clock: {},
		storage: seeded,
		network: catalogRoutes({
			seed: products,
			readDelay: 20,
			saveDelay: 2000,
			transform: (list) =>
				list.map((item) =>
					item.name.includes("XL") ? { ...item, name: "Server kept this" } : item,
				),
		}),
	});

	await app.waitFor("text:Blue Dream shrimp");
	await app.press("text:Blue Dream shrimp");
	await app.waitFor("text:CA$6.50");

	await app.press("Edit name");
	await app.clear("id:product-name");
	await app.type("id:product-name", "Blue Dream shrimp XL");
	await app.press("Save");

	// Optimistic: the field still holds the guess while the write is in flight.
	expect(app.value("id:product-name")).toBe("Blue Dream shrimp XL");

	await app.clock?.runFor(2500);
	await app.clock?.runFor(50);
	// The board is read again after the save, so the screen shows the server's value, not ours.
	await app.waitFor("text:Server kept this");
});

test("back returns to the catalog", async () => {
	const app = await open("../App.tsx", {
		clock: {},
		storage: seeded,
		network: shop(),
	});

	await app.waitFor("text:Blue Dream shrimp");
	await app.press("text:Blue Dream shrimp");
	await app.waitFor("text:CA$6.50");
	await app.press("label:Back");
	await app.waitFor("text:Java moss");
});
