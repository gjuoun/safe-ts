import { expect, open, test } from "nsh/test";

const has = (app: { texts(): string[] }, text: string) => app.texts().includes(text);

const fetches = (app: { texts(): string[] }): number => {
	const line = app.texts().find((text) => text.startsWith("fetches: "));
	return Number(line?.slice("fetches: ".length) ?? "NaN");
};

test("one module-level resource, two panels, one request", async () => {
	const app = await open("./App.tsx");
	await app.waitUntil(() => has(app, "Ada Lovelace"), { timeout: 5000 });
	expect(fetches(app)).toBe(1);

	await app.press("Refetch");
	await app.waitUntil(() => fetches(app) === 2, { timeout: 5000 });
});

test("a plain async function then refetch", async () => {
	const app = await open("./App.tsx");
	await app.waitUntil(() => has(app, "order 1"), { timeout: 5000 });

	await app.press("Add order");
	await app.waitUntil(() => has(app, "order 2"), { timeout: 5000 });

	await app.press("Add order");
	await app.waitUntil(() => has(app, "order 3"), { timeout: 5000 });
});

test("a Safe as a derived value", async () => {
	const app = await open("./App.tsx");
	expect(app.texts()).toContain("at least 3 characters");

	await app.type("Name", "Ada");
	expect(app.texts()).toContain("Ada");
});

test("useSafe without auto runs only when asked", async () => {
	const app = await open("./App.tsx");
	expect(app.texts()).toContain("not run yet");

	await app.press("Validate");
	expect(app.texts()).toContain("at least 3 characters");

	await app.type("Name (manual)", "Ada");
	expect(app.texts()).toContain("at least 3 characters");

	await app.press("Validate");
	expect(app.texts()).toContain("ok: Ada");
});

test("blurring the field runs the check", async () => {
	const app = await open("./App.tsx");
	expect(app.texts()).toContain("not run yet");

	await app.type("Name (manual)", "Ada");
	expect(app.texts()).toContain("not run yet");

	await app.type("Name", "x");
	expect(app.texts()).toContain("ok: Ada");
});
