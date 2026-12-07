import { expect, open, test } from "nsh/test";
import { catalogRoutes, pick, seeded } from "./catalog-network";

/** The shared stub server: a PUT mutates what the catalog refetch returns. */
const shop = (save: { status?: number } = {}) =>
	catalogRoutes({
		seed: pick(0),
		readDelay: 20,
		...(save.status === undefined ? {} : { save: { status: save.status } }),
	});

test("a field validates on blur", async () => {
	const app = await open("../App.tsx", { clock: {}, storage: seeded, network: shop() });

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
	const app = await open("../App.tsx", {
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

test("a rejected publish echoes the first validation message on the error line", async () => {
	const app = await open("../App.tsx", { clock: {}, storage: seeded, network: shop() });

	await app.waitFor("text:Blue Dream shrimp");
	await app.press("label:New product");
	await app.type("id:name", "ab");
	await app.type("id:price", "0");
	await app.press("Add to catalog");

	// Under the field once nameCheck paints, on the banner once save echoes the first failure.
	await app.waitUntil(
		() => app.texts().filter((text) => text === "at least 3 characters").length === 2,
		{ timeout: 5000 },
	);
});

test("a published product is on the shelf after the refetch", async () => {
	const app = await open("../App.tsx", { clock: {}, storage: seeded, network: shop() });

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
