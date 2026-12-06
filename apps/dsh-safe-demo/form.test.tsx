import { expect, open, test } from "nsh/test";

const LIST_ROUTE = "GET https://jsonplaceholder.typicode.com/posts?_limit=20";
const CREATE_ROUTE = "POST https://jsonplaceholder.typicode.com/posts";

const posts = [{ id: 1, userId: 1, title: "post one", body: "body one" }];

test("a field validates on blur", async () => {
	const app = await open("./App.tsx", {
		clock: {},
		network: { [LIST_ROUTE]: { body: posts } },
	});

	await app.waitFor("text:post one");
	await app.press("label:New post");
	await app.waitFor("text:Publish");

	await app.type("id:title", "ab");
	await app.type("id:body", "0123456789x");
	await app.waitFor("text:at least 3 characters");

	await app.clear("id:title");
	await app.type("id:title", "a good title");
	await app.clear("id:body");
	await app.type("id:body", "0123456789y");
	await app.waitFor("text:Title looks good");
	await app.waitFor("text:Body looks good");
});

test("a rejected publish keeps the draft and says why", async () => {
	const app = await open("./App.tsx", {
		clock: {},
		network: { [LIST_ROUTE]: { body: posts }, [CREATE_ROUTE]: { status: 422 } },
	});

	await app.waitFor("text:post one");
	await app.press("label:New post");
	await app.type("id:title", "a rejected title");
	await app.type("id:body", "a rejected body");
	await app.press("Publish");

	await app.waitUntil(() => app.texts().some((text) => text.includes("422")), {
		timeout: 5000,
	});
	expect(app.value("id:title")).toBe("a rejected title");
	expect(app.requests().some((request) => request.method === "POST")).toBe(true);
});

test("a published post returns to the list and invalidates it", async () => {
	const app = await open("./App.tsx", {
		clock: {},
		network: {
			[LIST_ROUTE]: { body: posts },
			[CREATE_ROUTE]: (request) => ({
				status: 201,
				body: { id: 101, userId: 1, ...JSON.parse(request.body ?? "{}") },
			}),
		},
	});

	await app.waitFor("text:post one");
	await app.press("label:New post");
	await app.type("id:title", "a brand new post");
	await app.type("id:body", "a brand new body");
	await app.press("Publish");

	await app.waitUntil(() => app.requests().some((request) => request.method === "POST"), {
		timeout: 5000,
	});
	const posted = app.requests().find((request) => request.method === "POST");
	expect(posted?.body ?? "").toContain("a brand new post");

	await app.waitFor("text:post one");
	await app.waitUntil(() => app.requests().filter((r) => r.method === "GET").length >= 2, {
		timeout: 5000,
	});
});
