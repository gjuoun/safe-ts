import { catalogRoutes, pick, seeded } from "./test/catalog-network";
import { open, test } from "nsh/test";

const routes = () => catalogRoutes({ seed: pick(0, 1, 3, 4) });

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
			storage: seeded,
			network: routes(),
		});

		await app.waitFor("text:Blue Dream shrimp");
		if (!(await shoot(app, `${SHOT_DIR}/list-${scheme}.png`))) return;

		await app.press("text:Blue Dream shrimp");
		await app.waitFor("text:CA$6.50");
		await app.screenshot(`${SHOT_DIR}/detail-${scheme}.png`);

		await app.press("label:Back");
		await app.waitFor("text:Java moss");
		await app.press("label:New product");
		await app.waitFor("text:Add to catalog");
		await app.screenshot(`${SHOT_DIR}/form-${scheme}.png`);

		await app.press("label:Back");
		await app.press("label:Settings");
		await app.waitFor("text:Appearance");
		await app.screenshot(`${SHOT_DIR}/settings-${scheme}.png`);
	});
}
