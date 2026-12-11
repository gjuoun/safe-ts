const target = process.argv[2];

if (target === undefined || !/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(target)) {
	console.error("usage: bun run version <x.y.z>");
	process.exit(2);
}

const manifests = [
	"packages/safe-ts/package.json",
	"packages/safe-ui/package.json",
	"packages/safe-ssr/package.json",
	"packages/safe-adapters/package.json",
];

for (const path of manifests) {
	const pkg: {
		name?: string;
		version?: string;
		peerDependencies?: Record<string, string>;
	} = await Bun.file(path).json();
	pkg.version = target;
	const peers = pkg.peerDependencies ?? {};
	const nextPeers = { ...peers };
	for (const name of ["@gjuoun/safe-ts", "@gjuoun/safe-ui"]) {
		if (peers[name] !== undefined) nextPeers[name] = `^${target}`;
	}
	if (Object.keys(nextPeers).length > 0) pkg.peerDependencies = nextPeers;
	await Bun.write(path, `${JSON.stringify(pkg, null, "\t")}\n`);
	console.log(`${pkg.name} → ${target}`);
}
