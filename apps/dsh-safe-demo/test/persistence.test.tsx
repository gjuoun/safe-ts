import { expect, open, test } from "nsh/test";
import { BOARD_ID, BOARD_KEY, CATALOG_KEY, catalogRoutes, pick, seeded } from "./catalog-network";

const products = pick(0, 3);

const storedEnvelope = (app: Awaited<ReturnType<typeof open>>): Record<string, unknown> =>
	JSON.parse(String(app.storage()[CATALOG_KEY]));

test("persistence: a v1 envelope is restored, then rewritten as v2", async () => {
	const app = await open("../App.tsx", {
		clock: {},
		storage: {
			[BOARD_KEY]: BOARD_ID,
			[CATALOG_KEY]: JSON.stringify({
				data: { id: BOARD_ID, version: 1, products },
				updatedAt: 1,
			}),
		},
		network: catalogRoutes({ seed: products, readDelay: 2000 }),
	});

	// The only path that paints these rows before the delayed refetch lands is the restore.
	expect(app.texts()).toContain("Blue Dream shrimp");
	await app.waitFor("text:Blue Dream shrimp");
	await app.clock?.runFor(2500);
	await app.waitUntil(() => app.requests().length >= 1, { timeout: 5000 });
	await app.waitFor("text:Java moss");

	expect(storedEnvelope(app).v).toBe(2);
	expect(storedEnvelope(app).data).toEqual({ id: BOARD_ID, version: 1, products });
});

test("persistence: a stored catalog the decoder refuses is evicted and the network answers", async () => {
	const app = await open("../App.tsx", {
		clock: {},
		storage: {
			[BOARD_KEY]: BOARD_ID,
			[CATALOG_KEY]: JSON.stringify({
				v: 2,
				data: { id: BOARD_ID, version: 1, products: [{ id: "p-1", name: "Ghost shrimp" }] },
				updatedAt: 1,
			}),
		},
		network: catalogRoutes({ seed: products, readDelay: 2000 }),
	});

	// The stored product has no price, so it never paints and the entry is gone before the refetch.
	expect(app.texts()).not.toContain("Ghost shrimp");
	expect(app.storage()[CATALOG_KEY]).toBeUndefined();
	await app.clock?.runFor(2500);
	await app.waitFor("text:Java moss");
	expect(app.texts()).not.toContain("Ghost shrimp");
	expect(storedEnvelope(app).data).toEqual({ id: BOARD_ID, version: 1, products });
});

test("persistence: an unreadable envelope is ignored and the network answers", async () => {
	const app = await open("../App.tsx", {
		clock: {},
		storage: { ...seeded, [CATALOG_KEY]: "not json at all" },
		network: catalogRoutes({ seed: products, readDelay: 20 }),
	});

	await app.waitFor("text:Blue Dream shrimp");
	expect(app.requests().length).toBe(1);
	expect(storedEnvelope(app).v).toBe(2);
});

test("persistence: an envelope from a newer schema is ignored", async () => {
	const app = await open("../App.tsx", {
		clock: {},
		storage: {
			...seeded,
			[CATALOG_KEY]: JSON.stringify({
				v: 9,
				data: { id: BOARD_ID, products: [] },
				updatedAt: 1,
			}),
		},
		network: catalogRoutes({ seed: products, readDelay: 20 }),
	});

	// A v9 envelope accepted as-is would paint the empty state instead of these rows.
	await app.waitFor("text:Java moss");
	expect(app.texts()).not.toContain("No products on the shelf yet");
	expect(storedEnvelope(app).v).toBe(2);
});
