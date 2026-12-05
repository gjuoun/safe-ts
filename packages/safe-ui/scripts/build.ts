import { readdir, rm, writeFile } from "node:fs/promises";

const run = (args: string[]) => {
	const proc = Bun.spawnSync(args, { stdout: "inherit", stderr: "inherit" });
	if (proc.exitCode !== 0) process.exit(proc.exitCode ?? 1);
};

await rm("dist", { recursive: true, force: true });

for (const [entry, outfile] of [
	["src/index.ts", "dist/ui.js"],
	["src/jsx-runtime.ts", "dist/jsx-runtime.js"],
]) {
	run([
		"bun",
		"build",
		entry,
		"--outfile",
		outfile,
		"--target",
		"node",
		"--format",
		"esm",
		"--external",
		"@gjuoun/safe-ts",
	]);
}

await writeFile("dist/jsx-dev-runtime.js", 'export * from "./jsx-runtime.js";\n');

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
