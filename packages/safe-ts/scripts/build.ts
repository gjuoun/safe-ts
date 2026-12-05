import { rm } from "node:fs/promises";

const run = (args: string[]) => {
	const proc = Bun.spawnSync(args, { stdout: "inherit", stderr: "inherit" });
	if (proc.exitCode !== 0) process.exit(proc.exitCode ?? 1);
};

await rm("dist", { recursive: true, force: true });

run(["bunx", "tsc", "-p", "tsconfig.build.json"]);

const size = (path: string) => (Bun.file(path).size / 1024).toFixed(1);
console.log(
	`dist: index.js ${size("dist/index.js")} KB, internal.js ${size("dist/internal.js")} KB`,
);
