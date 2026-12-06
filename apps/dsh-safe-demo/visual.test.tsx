import { open, test } from "nsh/test";

const LIST_ROUTE = "GET https://jsonplaceholder.typicode.com/posts?_limit=20";
const ONE_ROUTE = "GET https://jsonplaceholder.typicode.com/posts/1";

const posts = [
	{ id: 1, userId: 1, title: "post one", body: "body one" },
	{ id: 2, userId: 1, title: "post two", body: "body two" },
	{ id: 3, userId: 1, title: "post three", body: "body three" },
];

/**
 * The screens' screenshots. A screenshot needs a platform that draws, so this file only proves
 * anything under `nsh test --target macos` (driven by `plan/scripts/nsh-demo-shots.sh`, which
 * asserts the PNG count); headless it stops at the first screenshot with a printed reason.
 */
const SHOT_DIR = "/tmp/jun/safe-6-nsh/shots";

const shoot = async (
	app: { screenshot(path: string): Promise<Uint8Array> },
	path: string,
): Promise<boolean> => {
	try {
		await app.screenshot(path);
		return true;
	} catch (error) {
		console.log(`visual: no screenshot here (${String(error).slice(0, 70)})`);
		return false;
	}
};

const schemes = ["light", "dark"] as const;

for (const scheme of schemes) {
	test(`visual — four screens in ${scheme}`, async () => {
		const app = await open("./App.tsx", {
			clock: {},
			colorScheme: scheme,
			width: 420,
			height: 900,
			network: { [LIST_ROUTE]: { body: posts }, [ONE_ROUTE]: { body: posts[0] } },
		});

		await app.waitFor("text:post one");
		if (!(await shoot(app, `${SHOT_DIR}/list-${scheme}.png`))) return;

		await app.press("text:post one");
		await app.waitFor("text:body one");
		await app.screenshot(`${SHOT_DIR}/detail-${scheme}.png`);

		await app.press("label:Back");
		await app.waitFor("text:post two");
		await app.press("label:New post");
		await app.waitFor("text:Publish");
		await app.screenshot(`${SHOT_DIR}/form-${scheme}.png`);

		await app.press("label:Back");
		await app.press("label:Settings");
		await app.waitFor("text:Appearance");
		await app.screenshot(`${SHOT_DIR}/settings-${scheme}.png`);
	});
}
