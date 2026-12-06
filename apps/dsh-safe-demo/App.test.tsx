import { expect, open, test } from "nsh/test";

const OBJECTS = "https://api.restful-api.dev/objects";
const BOARD_ROUTE = `GET ${OBJECTS}/board-1`;

const products = [
	{ id: "p1", name: "Blue Dream shrimp", price: 6.5, stock: 24, category: "shrimp" },
	{ id: "p2", name: "Java moss", price: 7.5, stock: 30, category: "plant" },
];

const board = { id: "board-1", name: "Shrimp Lover catalog", data: { currency: "CAD", products } };
const seeded = { "dsh-safe-demo:board-id": "board-1" };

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

test("the shell opens on the catalog and reaches settings", async () => {
	const app = await open("./App.tsx", {
		storage: seeded,
		network: { [BOARD_ROUTE]: { body: board } },
	});
	await app.waitFor("text:Blue Dream shrimp");

	await app.press("label:Settings");
	await app.waitFor("text:Appearance");
	expect(app.texts()).toContain("Settings");

	await app.press("label:Back");
	await app.waitFor("text:Blue Dream shrimp");
});

test("every action carries a role and a name", async () => {
	const app = await open("./App.tsx", {
		storage: seeded,
		network: { [BOARD_ROUTE]: { body: board } },
	});
	await app.waitFor("text:Blue Dream shrimp");

	const buttons = namesIn(app.accessibility(), "button");
	expect(buttons.length).toBeGreaterThan(0);
	expect(buttons).toContain("Settings");
	expect(buttons).toContain("New product");
});

test("the appearance select closes on Escape", async () => {
	const app = await open("./App.tsx", {
		platform: "macos",
		storage: seeded,
		network: { [BOARD_ROUTE]: { body: board } },
	});
	await app.waitFor("text:Blue Dream shrimp");
	await app.press("label:Settings");
	await app.press("label:Appearance");
	await app.waitFor("text:Dark");

	await app.keyboard.press("escape");
	await app.waitUntil(() => app.count("text:Dark") === 0, { timeout: 5000 });
});

test("reduced motion still navigates", async () => {
	const app = await open("./App.tsx", {
		reducedMotion: true,
		storage: seeded,
		network: { [BOARD_ROUTE]: { body: board } },
	});
	await app.waitFor("text:Blue Dream shrimp");
	await app.press("text:Blue Dream shrimp");
	await app.waitFor("text:CA$6.50");
});
