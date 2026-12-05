import { expect, open, test } from "nsh/test";

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

test("safe-ts signals drive the NSH view", async () => {
	const app = await open("./App.tsx");
	expect(app.texts()).toContain("0");
	await app.press("Tap");
	await app.press("Tap");
	expect(app.texts()).toContain("2");
	expect(app.texts()).toContain("4");
});

test("safe-ts task reports pending then settles", async () => {
	const app = await open("./App.tsx");
	await app.press("Tap");
	expect(app.texts()).toContain("loading…");
	await sleep(500);
	expect(app.texts()).toContain("done: quote 1");
});

test("restarting a safe-ts task aborts the run in flight", async () => {
	const app = await open("./App.tsx");
	await sleep(400);
	expect(app.texts()).toContain("done: quote 0");
	const readAborted = (): number =>
		Number(
			app
				.texts()
				.find((t) => t.startsWith("aborted "))!
				.slice("aborted ".length),
		);
	const before = readAborted();

	await app.press("Tap");
	await sleep(60);
	await app.press("Tap");
	await sleep(700);

	expect(app.texts()).toContain("done: quote 2");
	expect(readAborted()).toBeGreaterThan(before);
});
