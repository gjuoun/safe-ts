import { open, test } from "nsh/test";

test("nothing settles before run(); onSettle is the continuation", async () => {
	const app = await open("./use-safe.tsx");
	await app.waitFor("text:idle");

	await app.press("run-once");
	await app.waitFor("text:settled:success");
});

test("error() exposes a fail mount's error after the settle", async () => {
	const app = await open("./use-safe.tsx");
	await app.waitFor("text:clean");

	await app.press("run-fail");
	await app.waitFor("text:no good");
});

test("auto re-runs when its tracked input changes and onSettle fires per settle", async () => {
	const app = await open("./use-safe.tsx");
	await app.waitFor("text:auto=1");

	await app.press("bump");
	await app.waitFor("text:auto=2");
});

test("pending() is still true in the press that called run()", async () => {
	const app = await open("./use-safe.tsx");
	await app.waitFor("text:not-run");

	await app.press("run-slow");
	await app.waitFor("text:pending-after-run");
});
