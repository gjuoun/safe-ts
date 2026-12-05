import { readdir, rm, writeFile } from "node:fs/promises";

const run = (args: string[]) => {
	const proc = Bun.spawnSync(args, { stdout: "inherit", stderr: "inherit" });
	if (proc.exitCode !== 0) process.exit(proc.exitCode ?? 1);
};

await rm("dist", { recursive: true, force: true });

run([
	"bun",
	"build",
	"src/index.ts",
	"--outfile",
	"dist/ui.js",
	"--target",
	"node",
	"--format",
	"esm",
	"--external",
	"@gjuoun/safe-ts",
]);

await writeFile("dist/jsx-runtime.js", 'export { Fragment, jsx, jsxs, jsxDEV } from "./ui.js";\n');
await writeFile(
	"dist/jsx-dev-runtime.js",
	'export { Fragment, jsx, jsxs, jsxDEV } from "./ui.js";\n',
);
await writeFile("dist/markers.js", 'export * from "./ui.js";\n');
await writeFile("dist/host.js", 'export * from "./ui.js";\n');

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
await rewriteDeclarations("dist/types");

const size = (path: string) => (Bun.file(path).size / 1024).toFixed(1);
console.log(
	`dist: ui.js ${size("dist/ui.js")} KB, jsx-runtime.js ${size("dist/jsx-runtime.js")} KB`,
);
