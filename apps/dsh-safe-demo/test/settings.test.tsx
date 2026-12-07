import { expect, open, test } from "nsh/test";

const STORED_APPEARANCE = "dsh-safe-demo:appearance";
const STORED_COUNT = "dsh-safe-demo:count";

const toSettings = async (app: {
	press(selector: string): Promise<void>;
	waitFor(selector: string): Promise<void>;
}) => {
	await app.press("label:Settings");
	await app.waitFor("text:Appearance");
};

test("choosing Dark stores the appearance", async () => {
	const app = await open("../App.tsx");
	await toSettings(app);

	await app.press("label:Appearance");
	await app.press("text:Dark");
	await app.waitUntil(() => app.storage()[STORED_APPEARANCE] === "dark", { timeout: 5000 });
	expect(app.storage()[STORED_APPEARANCE]).toBe("dark");
});

test("the counter persists each press", async () => {
	const app = await open("../App.tsx");
	await toSettings(app);

	await app.press("Increment");
	await app.press("Increment");
	await app.waitUntil(() => app.storage()[STORED_COUNT] === "2", { timeout: 5000 });
	expect(app.texts()).toContain("2");

	await app.press("Reset");
	await app.waitUntil(() => app.storage()[STORED_COUNT] === "0", { timeout: 5000 });
});

test("a stored counter is restored on launch", async () => {
	const app = await open("../App.tsx", {
		storage: { [STORED_COUNT]: "7", [STORED_APPEARANCE]: "dark" },
	});
	await toSettings(app);
	await app.waitUntil(() => app.texts().includes("7"), { timeout: 5000 });
	expect(app.texts()).toContain("7");
});
