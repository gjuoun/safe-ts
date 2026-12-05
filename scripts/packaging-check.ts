const fail = (message: string): never => {
	console.error("packaging: " + message);
	process.exit(1);
};

const run = (args: string[]) => {
	const proc = Bun.spawnSync(args, { stdout: "inherit", stderr: "inherit" });
	if (proc.exitCode !== 0) process.exit(proc.exitCode ?? 1);
};

run(["bun", "run", "scripts/build.ts"]);

type UiPackage = {
	exports?: Record<string, unknown>;
	sideEffects?: unknown;
	peerDependencies?: Record<string, string>;
};
const ui: UiPackage = await Bun.file("dist-ui/package.json").json();
const core: { exports?: Record<string, unknown> } = await Bun.file("package.json").json();

if (core.exports?.["./ui"] !== undefined) fail("core still exports ./ui — two copies could ship");
if (ui.peerDependencies?.["@gjuoun/safe-ts"] === undefined)
	fail("dist-ui/package.json has no peer dependency on the core");
if (!Array.isArray(ui.sideEffects) || !ui.sideEffects.includes("./ui.js"))
	fail('dist-ui/package.json must declare sideEffects ["./ui.js"]');
for (const subpath of [".", "./jsx-runtime", "./jsx-dev-runtime"]) {
	if (ui.exports?.[subpath] === undefined)
		fail("dist-ui/package.json is missing the " + subpath + " export");
}

const uiJs = await Bun.file("dist-ui/ui.js").text();
if (uiJs.includes("class SafeBase")) fail("dist-ui/ui.js embeds the core — Safe would exist twice");
if (!uiJs.includes('from "@gjuoun/safe-ts"'))
	fail("dist-ui/ui.js does not import the core package");

const coreJs = await Bun.file("dist/internal.js").text();
if (!coreJs.includes('from "./safe.js"'))
	fail("dist/internal.js does not re-export from the shared core module");

console.log("packaging: core has no ./ui, ui peers on the core, ui.js carries no core copy");
