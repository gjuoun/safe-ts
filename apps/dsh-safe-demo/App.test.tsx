import { catalogRoutes, pick, seeded } from "./test/catalog-network";
import { expect, open, test } from "nsh/test";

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

const routes = () => catalogRoutes({ seed: pick(0, 3) });

test("the shell opens on the catalog and reaches settings", async () => {
	const app = await open("./App.tsx", {
		storage: seeded,
		network: routes(),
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
		network: routes(),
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
		network: routes(),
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
		network: routes(),
	});
	await app.waitFor("text:Blue Dream shrimp");
	await app.press("text:Blue Dream shrimp");
	await app.waitFor("text:CA$6.50");
});
