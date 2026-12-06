import { expect, open, test } from "nsh/test";

const LIST_ROUTE = "GET https://jsonplaceholder.typicode.com/posts?_limit=20";
const ONE_ROUTE = "GET https://jsonplaceholder.typicode.com/posts/1";
const SAVE_ROUTE = "POST https://jsonplaceholder.typicode.com/posts/1";

const posts = [
	{ id: 1, userId: 1, title: "post one", body: "body one" },
	{ id: 2, userId: 1, title: "post two", body: "body two" },
];

test("a row press prefetches, and the title edit is optimistic", async () => {
	const app = await open("./App.tsx", {
		clock: {},
		network: {
			[LIST_ROUTE]: { body: posts },
			[ONE_ROUTE]: { body: posts[0] },
			[SAVE_ROUTE]: (request) => ({
				status: 200,
				body: JSON.parse(request.body ?? "{}"),
				delay: 2000,
			}),
		},
	});

	await app.waitFor("text:post one");
	expect(app.requests().length).toBe(1);

	await app.press("text:post one");
	await app.waitFor("text:body one");
	expect(app.requests().length).toBe(2);

	await app.press("Edit title");
	await app.clear("id:title");
	await app.type("id:title", "edited title");
	await app.press("Save");

	expect(app.value("id:title")).toBe("edited title");
	expect(app.requests().length).toBe(3);
	expect(app.requests()[2].body ?? "").toContain("edited title");

	await app.clock?.runFor(2500);
	await app.waitUntil(() => app.requests().length >= 4, { timeout: 5000 });
	await app.waitFor("text:edited title");
});

test("a rejected save reverts the title and says why", async () => {
	const app = await open("./App.tsx", {
		clock: {},
		network: {
			[LIST_ROUTE]: { body: posts },
			[ONE_ROUTE]: { body: posts[0] },
			[SAVE_ROUTE]: { status: 500 },
		},
	});

	await app.waitFor("text:post one");
	await app.press("text:post one");
	await app.waitFor("text:body one");

	await app.press("Edit title");
	await app.clear("id:title");
	await app.type("id:title", "rejected title");
	await app.press("Save");

	await app.waitUntil(() => app.texts().some((text) => text.includes("500")), {
		timeout: 5000,
	});
	// the draft survives the failure; the cache went back to what it held
	expect(app.value("id:title")).toBe("rejected title");
	await app.press("Cancel");
	await app.waitFor("text:post one");
	await app.press("label:Back");
	await app.waitFor("text:post two");
	expect(app.texts()).toContain("post one");
});

test("back returns to the list", async () => {
	const app = await open("./App.tsx", {
		clock: {},
		network: { [LIST_ROUTE]: { body: posts }, [ONE_ROUTE]: { body: posts[0] } },
	});

	await app.waitFor("text:post one");
	await app.press("text:post one");
	await app.waitFor("text:body one");
	await app.press("label:Back");
	await app.waitFor("text:post two");
	expect(app.requests().length).toBe(2);
});
