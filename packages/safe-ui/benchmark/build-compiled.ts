import plugin from "./jsx-tpl-plugin.ts";

const entry = process.argv[2];
const outfile = process.argv[3];
const target = process.argv[4] || "bun";
const result = await Bun.build({ entrypoints: [entry], target, plugins: [plugin] });
if (!result.success) {
	console.error(result.logs);
	process.exit(1);
}
await Bun.write(outfile, result.outputs[0]);
console.log("built " + outfile + " outputs=" + result.outputs.length);
