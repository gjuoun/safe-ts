import { readFileSync } from "node:fs";

const html = readFileSync("examples/ssr/dist/app.html", "utf8");
const bundle = readFileSync("examples/ssr/dist/hydrate.js", "utf8");
const page = `<!doctype html><html><head><meta charset="utf-8"><title>safe-ts ui — SSR</title></head>
<body>${html}<script type="module">${bundle}</script></body></html>`;

Bun.serve({
	port: 3940,
	fetch: () => new Response(page, { headers: { "content-type": "text/html" } }),
});
console.log("ssr demo: http://localhost:3940");
