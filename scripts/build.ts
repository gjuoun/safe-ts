import { readdir, rm, writeFile } from "node:fs/promises";

const run = (args: string[]) => {
	const proc = Bun.spawnSync(args, { stdout: "inherit", stderr: "inherit" });
	if (proc.exitCode !== 0) process.exit(proc.exitCode ?? 1);
};

await rm("dist", { recursive: true, force: true });
await rm("dist-ui", { recursive: true, force: true });

run(["bunx", "tsc", "-p", "tsconfig.build.json"]);

for (const entry of ["index", "internal"]) {
	run([
		"bunx",
		"dts-bundle-generator",
		"-o",
		`dist/${entry}.d.ts`,
		`src/${entry}.ts`,
		"--project",
		"tsconfig.json",
		"--no-check",
	]);
}

run([
	"bun",
	"build",
	"src/ui/index.ts",
	"--outfile",
	"dist-ui/ui.js",
	"--target",
	"node",
	"--format",
	"esm",
	"--external",
	"@gjuoun/safe-ts",
]);
run([
	"bun",
	"build",
	"src/ui/jsx-runtime.ts",
	"--outfile",
	"dist-ui/jsx-runtime.js",
	"--target",
	"node",
	"--format",
	"esm",
	"--external",
	"@gjuoun/safe-ts",
]);
await writeFile("dist-ui/jsx-dev-runtime.js", 'export * from "./jsx-runtime.js";\n');

run(["bunx", "tsc", "-p", "tsconfig.types.json"]);

const rewriteDeclarations = async (dir: string): Promise<void> => {
	for (const entry of await readdir(dir, { withFileTypes: true })) {
		const path = `${dir}/${entry.name}`;
		if (entry.isDirectory()) {
			await rewriteDeclarations(path);
			continue;
		}
		if (!entry.name.endsWith(".d.ts")) continue;
		const text = await Bun.file(path).text();
		const next = text.replaceAll(/(from "\.\/[^"]+)\.ts"/g, '$1.js"');
		if (next !== text) await writeFile(path, next);
	}
};
await rewriteDeclarations("dist-ui/types");

const pkg: { version: string } = await Bun.file("package.json").json();
const uiPkg = {
	name: "@gjuoun/safe-ui",
	version: pkg.version,
	description:
		"The SAFE ui layer: signal-driven DOM rendering for @gjuoun/safe-ts — no VDOM, lifecycle through Safe.defer and Scope.",
	type: "module",
	main: "./ui.js",
	types: "./types/ui/index.d.ts",
	exports: {
		".": { types: "./types/ui/index.d.ts", import: "./ui.js" },
		"./jsx-runtime": { types: "./types/ui/jsx-runtime.d.ts", import: "./jsx-runtime.js" },
		"./jsx-dev-runtime": { types: "./types/ui/jsx-runtime.d.ts", import: "./jsx-dev-runtime.js" },
	},
	files: ["ui.js", "jsx-runtime.js", "jsx-dev-runtime.js", "types"],
	sideEffects: ["./ui.js"],
	peerDependencies: { "@gjuoun/safe-ts": `^${pkg.version}` },
	license: "MIT",
};
await writeFile("dist-ui/package.json", `${JSON.stringify(uiPkg, null, 2)}\n`);

const size = (path: string) => (Bun.file(path).size / 1024).toFixed(1);
console.log(
	`dist: index.js ${size("dist/index.js")} KB, internal.js ${size("dist/internal.js")} KB; ` +
		`dist-ui: ui.js ${size("dist-ui/ui.js")} KB, jsx-runtime.js ${size("dist-ui/jsx-runtime.js")} KB`,
);
