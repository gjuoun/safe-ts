import { expect, open, test } from "nsh/test";

const POSTS_ROUTE = "GET https://jsonplaceholder.typicode.com/posts?_limit=20";
const ONE_ROUTE = "GET https://jsonplaceholder.typicode.com/posts/1";

const posts = [
	{ id: 1, userId: 1, title: "post one", body: "body one" },
	{ id: 2, userId: 1, title: "post two", body: "body two" },
];

interface TreeNode {
	readonly role?: string | null;
	readonly label?: string | null;
	readonly children?: readonly TreeNode[];
}

const namesIn = (node: TreeNode | null, role: string, into: string[] = []): string[] => {
	if (node === null) return into;
	if (node.role === role && typeof node.label === "string") into.push(node.label);
	for (const child of node.children ?? []) namesIn(child, role, into);
	return into;
};

test("the shell opens on the list and reaches settings", async () => {
	const app = await open("./App.tsx", {
		network: { [POSTS_ROUTE]: { body: posts }, [ONE_ROUTE]: { body: posts[0] } },
	});
	await app.waitFor("text:post one");

	await app.press("label:Settings");
	await app.waitFor("text:Appearance");
	expect(app.texts()).toContain("Settings");

	await app.press("label:Back");
	await app.waitFor("text:post one");
});

test("every action carries a role and a name", async () => {
	const app = await open("./App.tsx", {
		network: { [POSTS_ROUTE]: { body: posts }, [ONE_ROUTE]: { body: posts[0] } },
	});
	await app.waitFor("text:post one");

	const buttons = namesIn(app.accessibility(), "button");
	expect(buttons.length).toBeGreaterThan(0);
	expect(buttons).toContain("Settings");
	expect(buttons).toContain("New post");
});

test("the appearance select closes on Escape", async () => {
	const app = await open("./App.tsx", {
		platform: "macos",
		network: { [POSTS_ROUTE]: { body: posts }, [ONE_ROUTE]: { body: posts[0] } },
	});
	await app.waitFor("text:post one");
	await app.press("label:Settings");
	await app.press("label:Appearance");
	await app.waitFor("text:Dark");

	await app.keyboard.press("escape");
	await app.waitUntil(() => app.count("text:Dark") === 0, { timeout: 5000 });
});

test("reduced motion still navigates", async () => {
	const app = await open("./App.tsx", {
		reducedMotion: true,
		network: { [POSTS_ROUTE]: { body: posts }, [ONE_ROUTE]: { body: posts[0] } },
	});
	await app.waitFor("text:post one");
	await app.press("text:post one");
	await app.waitFor("text:body one");
});
