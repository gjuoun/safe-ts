const target = process.argv[2];

if (target === undefined || !/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(target)) {
	console.error("usage: bun run version <x.y.z>");
	process.exit(2);
}

const manifests = ["packages/safe-ts/package.json", "packages/safe-ui/package.json"];

for (const path of manifests) {
	const pkg: {
		name?: string;
		version?: string;
		peerDependencies?: Record<string, string>;
	} = await Bun.file(path).json();
	pkg.version = target;
	const peer = pkg.peerDependencies?.["@gjuoun/safe-ts"];
	if (peer !== undefined)
		pkg.peerDependencies = { ...pkg.peerDependencies, "@gjuoun/safe-ts": `^${target}` };
	await Bun.write(path, `${JSON.stringify(pkg, null, "\t")}\n`);
	console.log(`${pkg.name} → ${target}${peer === undefined ? "" : ` (peer ^${target})`}`);
}
