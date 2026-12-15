import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { renderToString as solidRender } from "solid-js/web";
import { renderToString as safeRender } from "../../safe-ssr/src/render.ts";
import { jsx } from "../src/jsx-runtime.ts";
import { Table as SolidTable } from "./table-solid.compiled.mjs";

const ROWS_N = Number(process.env.ROWS || 1000);
const ITERS = Number(process.env.ITERS || 100);
const TRIALS = 5;
const rows = Array.from({ length: ROWS_N }, (_, i) => ({
	id: i,
	name: "name-" + i,
	value: (i * 7) % 997,
}));

function reactTable() {
	return React.createElement(
		"div",
		null,
		React.createElement("h1", null, "Count " + rows.length),
		React.createElement(
			"table",
			null,
			React.createElement(
				"tbody",
				null,
				rows.map((r) =>
					React.createElement(
						"tr",
						{ key: r.id },
						React.createElement("td", null, r.id),
						React.createElement("td", null, r.name),
						React.createElement("td", null, r.value),
					),
				),
			),
		),
	);
}
function safeTable() {
	return jsx("div", {
		children: [
			jsx("h1", { children: ["Count " + rows.length] }),
			jsx("table", {
				children: [
					jsx("tbody", {
						children: rows.map((r) =>
							jsx("tr", {
								children: [
									jsx("td", { children: [String(r.id)] }),
									jsx("td", { children: [r.name] }),
									jsx("td", { children: [String(r.value)] }),
								],
							}),
						),
					}),
				],
			}),
		],
	});
}
function stats(label, html) {
	const stripped = html.replace(/<!--[\s\S]*?-->/g, "");
	const trCount = (stripped.match(/<tr>/g) || []).length;
	const last = rows[rows.length - 1];
	console.log(
		label.padEnd(16) +
			" len=" +
			html.length +
			" strippedLen=" +
			stripped.length +
			" tr=" +
			trCount +
			" hasLast=" +
			(stripped.includes("name-" + last.id) && stripped.includes("<td>" + last.value + "</td>")),
	);
	return stripped;
}
async function bench(label, renderFn) {
	const first = await renderFn();
	const stripped = stats(label, first);
	const samples = [];
	for (let t = 0; t < TRIALS; t++) {
		const t0 = performance.now();
		for (let i = 0; i < ITERS; i++) await renderFn();
		samples.push((performance.now() - t0) / ITERS);
		if (globalThis.Bun && Bun.gc) Bun.gc();
	}
	samples.sort((a, b) => a - b);
	const med = samples[Math.floor(samples.length / 2)];
	console.log(
		label.padEnd(16) +
			" median " +
			med.toFixed(3) +
			" ms/render  min " +
			samples[0].toFixed(3) +
			" ms/render  (" +
			ROWS_N +
			" rows, " +
			ITERS +
			" iters/trial)",
	);
	return stripped;
}
console.log("=== SSR render  rows=" + ROWS_N + " ===");
const sSafe = await bench("safe-ssr", async () => (await safeRender(() => safeTable())).html);
const sReact = await bench("react", async () => renderToStaticMarkup(reactTable()));
const sSolid = await bench("solid-compiled", async () => solidRender(() => SolidTable({ rows })));
console.log("react==solid stripped identical: " + (sReact === sSolid));
console.log("safe stripped starts: " + sSafe.slice(0, 120));
console.log("solid stripped starts: " + sSolid.slice(0, 120));
