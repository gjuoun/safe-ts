import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const out = join(tmpdir(), "safe-ts-doc-check");

await mkdir(out, { recursive: true });
const files: string[] = [];
let blocks = 0;

const targets: [string, string][] = [["root", `${root}README.md`]];
for (const lang of ["en", "zh"]) {
	const dir = `${root}docs/${lang}`;
	for (const file of await readdir(dir)) {
		if (file.endsWith(".md")) targets.push([lang, `${dir}/${file}`]);
	}
}

for (const [lang, path] of targets) {
	{
		const file = path.slice(path.lastIndexOf("/") + 1);
		const text = await readFile(path, "utf8");
		const found = text.matchAll(/```ts\n([\s\S]*?)```/g);
		let i = 0;
		for (const match of found) {
			const path = `${out}/${lang}-${file.replace(/\.md$/, "")}-${i++}.ts`;
			await writeFile(path, match[1] ?? "");
			files.push(path);
			blocks++;
		}
	}
}

const adaptersDocs = `${root}../safe-adapters/docs/en`;
for (const file of await readdir(adaptersDocs)) {
	if (file.endsWith(".md")) targets.push(["adapters", `${adaptersDocs}/${file}`]);
}

console.log(`doc-check: ${blocks} blocks from docs → ${out}`);
if (files.length === 0) process.exit(0);

const tsconfig = {
	compilerOptions: {
		lib: ["ESNext", "DOM", "DOM.Iterable"],
		target: "ESNext",
		module: "ESNext",
		moduleResolution: "bundler",
		allowImportingTsExtensions: true,
		verbatimModuleSyntax: true,
		noEmit: true,
		strict: true,
		skipLibCheck: true,
		typeRoots: [join(root, "../..", "node_modules", "@types")],
		jsx: "react-jsx",
		jsxImportSource: "@gjuoun/safe-ui",
		paths: {
			"@gjuoun/safe-ts": [`${root}src/index.ts`],
			"@gjuoun/safe-ts/internal": [`${root}src/internal.ts`],
			"@gjuoun/safe-ui": [`${root}../safe-ui/src/index.ts`],
			"@gjuoun/safe-ui/jsx-runtime": [`${root}../safe-ui/src/jsx-runtime.ts`],
			"@gjuoun/safe-ui/jsx-dev-runtime": [`${root}../safe-ui/src/jsx-runtime.ts`],
			"@gjuoun/safe-ui/host": [`${root}../safe-ui/src/host.ts`],
			"@gjuoun/safe-ui/defer": [`${root}../safe-ui/src/defer.ts`],
			"@gjuoun/safe-ui/markers": [`${root}../safe-ui/src/markers.ts`],
			"@gjuoun/safe-ssr": [`${root}../safe-ssr/src/index.ts`],
			"@gjuoun/safe-ssr/markers": [`${root}../safe-ssr/src/markers.ts`],
			"@gjuoun/safe-ssr/hydrate": [`${root}../safe-ssr/src/hydrate.ts`],
			"@gjuoun/safe-adapters/zod": [`${root}../safe-adapters/src/zod.ts`],
			"@gjuoun/safe-adapters/valibot": [`${root}../safe-adapters/src/valibot.ts`],
			"@gjuoun/safe-adapters/arktype": [`${root}../safe-adapters/src/arktype.ts`],
			"@gjuoun/safe-adapters/typebox": [`${root}../safe-adapters/src/typebox.ts`],
		},
	},
	include: files,
};
await writeFile(join(out, "tsconfig.json"), JSON.stringify(tsconfig, null, 2));

const proc = Bun.spawnSync(["bunx", "tsc", "-p", join(out, "tsconfig.json")], {
	stdout: "inherit",
	stderr: "inherit",
});
if (proc.exitCode !== 0) {
	console.log("doc-check FAILED");
	process.exit(proc.exitCode ?? 1);
}
console.log(`doc-check: ${blocks} blocks typecheck`);
