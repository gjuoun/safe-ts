import { expect, open, test } from "nsh/test";

const POSTS_URL = "https://jsonplaceholder.typicode.com/posts?_limit=20";
const POSTS_ROUTE = `GET ${POSTS_URL}`;
const PERSIST_KEY = `q:${JSON.stringify(["posts"])}`;

const posts = [
	{ id: 1, userId: 1, title: "post one", body: "body one" },
	{ id: 2, userId: 1, title: "post two", body: "body two" },
];

test("the list loads once, and a pull refreshes it", async () => {
	const app = await open("./App.tsx", {
		clock: {},
		network: { [POSTS_ROUTE]: { body: posts, delay: 40 } },
	});

	await app.waitFor("text:post one");
	expect(app.requests().length).toBe(1);

	await app.drag("id:posts", { y: 240 });
	await app.waitUntil(() => app.requests().length === 2, { timeout: 5000 });
	await app.waitFor("text:post two");
});

test("a fresh entry makes no request when the screen comes back", async () => {
	const app = await open("./App.tsx", {
		clock: {},
		network: { [POSTS_ROUTE]: { body: posts, delay: 40 } },
	});

	await app.waitFor("text:post one");
	expect(app.requests().length).toBe(1);

	await app.press("label:Settings");
	await app.waitFor("text:Appearance");
	await app.press("label:Back");
	await app.waitFor("text:post one");
	expect(app.requests().length).toBe(1);
});

test("a failed load shows the error and Retry asks again", async () => {
	const app = await open("./App.tsx", {
		clock: {},
		network: { [POSTS_ROUTE]: { error: "offline" } },
	});

	await app.waitFor("text:/network failed/i");
	await app.press("Retry");
	await app.waitUntil(() => app.requests().length === 2, { timeout: 5000 });
});

test("an empty answer shows the empty state", async () => {
	const app = await open("./App.tsx", {
		clock: {},
		network: { [POSTS_ROUTE]: { body: [] } },
	});

	await app.waitFor("text:No posts yet");
});

test("a persisted value paints before any request", async () => {
	const app = await open("./App.tsx", {
		clock: {},
		storage: { [PERSIST_KEY]: JSON.stringify({ data: posts, updatedAt: Date.now() }) },
		network: { [POSTS_ROUTE]: { body: posts, delay: 40 } },
	});

	await app.waitFor("text:post one");
	expect(app.requests().length).toBe(0);
});
