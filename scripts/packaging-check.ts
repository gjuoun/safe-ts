const fail = (message: string): never => {
	console.error(`packaging: ${message}`);
	process.exit(1);
};

type Manifest = {
	name?: string;
	version?: string;
	exports?: Record<string, unknown>;
	sideEffects?: unknown;
	peerDependencies?: Record<string, string>;
};

const core: Manifest = await Bun.file("packages/safe-ts/package.json").json();
const ui: Manifest = await Bun.file("packages/safe-ui/package.json").json();
const ssr: Manifest = await Bun.file("packages/safe-ssr/package.json").json();
const adapters: Manifest = await Bun.file("packages/safe-adapters/package.json").json();

if (core.exports?.["./ui"] !== undefined)
	fail("the core still exports ./ui — two copies could ship");
if (ui.peerDependencies?.["@gjuoun/safe-ts"] === undefined)
	fail("the ui package has no peer dependency on the core");
if (!Array.isArray(ui.sideEffects) || !ui.sideEffects.includes("./dist/ui.js"))
	fail('the ui package must declare sideEffects ["./dist/ui.js"]');
for (const subpath of [".", "./jsx-runtime", "./jsx-dev-runtime"]) {
	if (ui.exports?.[subpath] === undefined) fail(`the ui package is missing the ${subpath} export`);
}
if (core.version !== ui.version) fail(`versions disagree: core ${core.version}, ui ${ui.version}`);
const peer = ui.peerDependencies?.["@gjuoun/safe-ts"];
if (peer !== `^${ui.version}`)
	fail(`the ui peer range ${peer} does not match its version ${ui.version}`);

const uiJs = await Bun.file("packages/safe-ui/dist/ui.js").text();
if (uiJs.includes("class SafeBase")) fail("the ui bundle embeds the core — Safe would exist twice");
if (!uiJs.includes('from "@gjuoun/safe-ts"'))
	fail("the ui bundle does not import the core package");

const jsxRuntime = await Bun.file("packages/safe-ui/dist/jsx-runtime.js").text();
if (jsxRuntime.includes("ambient scope"))
	fail("jsx-runtime.js carries its own reactive graph — it must re-export ui.js");
if (!jsxRuntime.includes('from "./ui.js"'))
	fail("jsx-runtime.js does not re-export from ui.js — two module instances would exist");

const jsxDevRuntime = await Bun.file("packages/safe-ui/dist/jsx-dev-runtime.js").text();
if (!jsxDevRuntime.includes('from "./ui.js"'))
	fail("jsx-dev-runtime.js does not re-export from ui.js — two module instances would exist");
if (!/\bjsxDEV\b/.test(jsxDevRuntime))
	fail(
		"jsx-dev-runtime.js drops the jsxDEV binding — dev JSX transforms (vite --jsxDev) cannot resolve it",
	);

const coreJs = await Bun.file("packages/safe-ts/dist/internal.js").text();
if (!coreJs.includes('from "./safe.js"'))
	fail("dist/internal.js does not re-export from the shared core module");
const coreIndexJs = await Bun.file("packages/safe-ts/dist/index.js").text();
for (const name of ["signal", "computed", "task", "watch", "batch", "untrack"]) {
	if (new RegExp(`\\b${name}\\b`).test(coreIndexJs))
		fail(`the core bundle still exposes ${name} — the reactive layer belongs to @gjuoun/safe-ui`);
}

if (ssr.peerDependencies?.["@gjuoun/safe-ts"] === undefined)
	fail("the ssr package has no peer dependency on the core");
if (ssr.peerDependencies?.["@gjuoun/safe-ui"] === undefined)
	fail("the ssr package has no peer dependency on the ui package");
for (const subpath of [".", "./markers", "./hydrate"]) {
	if (ssr.exports?.[subpath] === undefined)
		fail(`the ssr package is missing the ${subpath} export`);
}
if (ssr.version !== core.version)
	fail(`versions disagree: core ${core.version}, ssr ${ssr.version}`);
const ssrCorePeer = ssr.peerDependencies?.["@gjuoun/safe-ts"];
const ssrUiPeer = ssr.peerDependencies?.["@gjuoun/safe-ui"];
if (ssrCorePeer !== `^${ssr.version}`)
	fail(`the ssr core peer range ${ssrCorePeer} does not match its version ${ssr.version}`);
if (ssrUiPeer !== `^${ssr.version}`)
	fail(`the ssr ui peer range ${ssrUiPeer} does not match its version ${ssr.version}`);
if (ssr.sideEffects !== false) fail("the ssr package must declare sideEffects false");

const ssrJs = await Bun.file("packages/safe-ssr/dist/index.js").text();
if (ssrJs.includes("class SafeBase"))
	fail("the ssr bundle embeds the core — Safe would exist twice");

const hydrateJs = await Bun.file("packages/safe-ssr/dist/hydrate.js").text();
if (hydrateJs.includes("class SafeBase"))
	fail("the hydrate bundle embeds the core — Safe would exist twice");
if (!hydrateJs.includes('from "@gjuoun/safe-ui"'))
	fail("the hydrate bundle does not import the ui package");

if (adapters.peerDependencies?.["@gjuoun/safe-ts"] === undefined)
	fail("the adapters package has no peer dependency on the core");
for (const subpath of ["./zod", "./valibot", "./arktype", "./typebox"]) {
	if (adapters.exports?.[subpath] === undefined)
		fail(`the adapters package is missing the ${subpath} export`);
}
if (adapters.version !== core.version)
	fail(`versions disagree: core ${core.version}, adapters ${adapters.version}`);
const adaptersPeer = adapters.peerDependencies?.["@gjuoun/safe-ts"];
if (adaptersPeer !== `^${adapters.version}`)
	fail(`the adapters peer range ${adaptersPeer} does not match its version ${adapters.version}`);
if (adapters.sideEffects !== true)
	fail("the adapters package must declare sideEffects true for validator activation");

console.log("packaging: one core, ui + ssr + adapters peer on it, one version, no embedded copy");
