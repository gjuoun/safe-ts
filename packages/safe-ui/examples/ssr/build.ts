import { mkdirSync, writeFileSync } from "node:fs";
import { renderToString } from "@gjuoun/safe-ssr";
import { signal } from "@gjuoun/safe-ui";
import { jsx } from "@gjuoun/safe-ui/jsx-runtime";

mkdirSync("examples/ssr/dist", { recursive: true });

const count = signal(0);
const App = () =>
	jsx("main", {
		"data-app": true,
		children: [
			jsx("h1", { children: "safe-ts ui — SSR" }),
			jsx("p", { "data-count": true, children: [count] }),
			jsx("button", { "data-btn": true, onClick: () => count(count() + 1), children: "+1" }),
		],
	});

const { html } = await renderToString(() => App());
writeFileSync("examples/ssr/dist/app.html", html);

await Bun.build({
	entrypoints: ["examples/ssr/hydrate.ts"],
	outdir: "examples/ssr/dist",
	target: "browser",
	format: "esm",
	external: [],
});

console.log("rendered:", html.length, "bytes → examples/ssr/dist/app.html");
