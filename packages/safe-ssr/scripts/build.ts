import { readdir, rm, writeFile } from "node:fs/promises";

const run = (args: string[]) => {
	const proc = Bun.spawnSync(args, { stdout: "inherit", stderr: "inherit" });
	if (proc.exitCode !== 0) process.exit(proc.exitCode ?? 1);
};

await rm("dist", { recursive: true, force: true });

for (const entry of ["index", "markers", "hydrate"]) {
	run([
		"bun",
		"build",
		`src/${entry}.ts`,
		"--outfile",
		`dist/${entry}.js`,
		"--target",
		"node",
		"--format",
		"esm",
		"--external",
		"@gjuoun/safe-ts",
		"--external",
		"@gjuoun/safe-ui",
	]);
}

run(["bunx", "tsc", "-p", "tsconfig.build.json"]);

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
	`dist: index.js ${size("dist/index.js")} KB, markers.js ${size("dist/markers.js")} KB, hydrate.js ${size("dist/hydrate.js")} KB`,
);
