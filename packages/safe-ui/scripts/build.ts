import { rm, writeFile } from "node:fs/promises";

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
await writeFile("dist/jsx-dev-runtime.js", 'export { Fragment, jsxDEV as jsx } from "./ui.js";\n');

run(["bunx", "tsc", "-p", "tsconfig.types.json"]);

const size = (path: string) => (Bun.file(path).size / 1024).toFixed(1);
console.log(
	`dist: ui.js ${size("dist/ui.js")} KB, jsx-runtime.js ${size("dist/jsx-runtime.js")} KB`,
);
