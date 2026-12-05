import { mkdirSync, writeFileSync } from "node:fs";
import { renderToStringAsync } from "@gjuoun/safe-ssr";
import { App, jsonPlaceholder } from "./app.tsx";

mkdirSync("examples/dist", { recursive: true });

const API = "https://jsonplaceholder.typicode.com";
const { html } = await renderToStringAsync(() => App(jsonPlaceholder(API)));
writeFileSync("examples/dist/app.html", html);

await Bun.build({
	entrypoints: ["examples/hydrate.ts"],
	outdir: "examples/dist",
	target: "browser",
	format: "esm",
});

console.log("rendered:", html.length, "bytes → examples/dist/app.html");
