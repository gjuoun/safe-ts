const run = (label: string, args: string[]) => {
	const proc = Bun.spawnSync(args, { stdout: "inherit", stderr: "inherit" });
	if (proc.exitCode !== 0) {
		console.error(`guardrail: ${label} failed`);
		process.exit(proc.exitCode ?? 1);
	}
};

const checks: [string, string[]][] = [
	["biome", ["bunx", "biome", "check", "."]],
	["packages", ["bun", "run", "--filter", "*", "check"]],
	["build", ["bun", "run", "build"]],
	["packaging", ["bun", "scripts/packaging-check.ts"]],
	["docs", ["bun", "run", "--cwd", "packages/safe-ts", "docs:check"]],
];

for (const [label, args] of checks) run(label, args);
console.log("guardrail: all gates green");
