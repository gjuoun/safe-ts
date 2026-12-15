import { Window } from "happy-dom";

const win = new Window({ url: "http://localhost/" });
globalThis.document = win.document;
globalThis.window = win;
globalThis.Node = win.Node;
globalThis.Element = win.Element;
globalThis.HTMLElement = win.HTMLElement;
globalThis.SVGElement = win.SVGElement;
globalThis.DocumentFragment = win.DocumentFragment;
globalThis.Text = win.Text;
globalThis.Comment = win.Comment;
globalThis.MutationObserver = win.MutationObserver;
globalThis.getComputedStyle = win.getComputedStyle.bind(win);

const React = (await import("react")).default;
const { createRoot } = await import("react-dom/client");
const { flushSync } = await import("react-dom");
const { signal, mount } = await import("../src/index.ts");
const { jsx } = await import("../src/jsx-runtime.ts");
const solid = await import("solid-js");
const solidWeb = await import("solid-js/web");

const ROWS_N = 1000;
const TRIALS = 5;
const tick = () => new Promise((r) => setTimeout(r, 0));
const labels = (suffix) => Array.from({ length: ROWS_N }, (_, i) => "row-" + i + "-" + suffix);
function median(samples) {
	samples.sort((a, b) => a - b);
	return samples[Math.floor(samples.length / 2)];
}
function freshContainer() {
	const d = document.createElement("div");
	document.body.appendChild(d);
	return d;
}

async function safeMountOnce() {
	const sigs = labels("v0").map((l) => signal(l));
	const container = freshContainer();
	const t0 = performance.now();
	const handle = mount(
		() => jsx("div", { children: sigs.map((s) => jsx("div", { children: [() => s()] })) }),
		container,
	);
	for (let i = 0; i < 50 && !container.textContent.includes("row-999-v0"); i++)
		await Promise.resolve();
	const dt = performance.now() - t0;
	const txt = container.textContent;
	await handle.dispose();
	container.remove();
	return { dt, ok: txt.includes("row-999-v0"), sigs };
}
async function benchSafeMount() {
	await safeMountOnce();
	const samples = [];
	let ok = false;
	for (let t = 0; t < TRIALS; t++) {
		const r = await safeMountOnce();
		ok = r.ok;
		samples.push(r.dt);
		if (Bun.gc) Bun.gc();
	}
	console.log("safe-ui mount-1000        median " + median(samples).toFixed(2) + "ms ok=" + ok);
}
async function benchSafeUpdate() {
	const sigs = labels("v0").map((l) => signal(l));
	const container = freshContainer();
	const handle = mount(
		() => jsx("div", { children: sigs.map((s) => jsx("div", { children: [() => s()] })) }),
		container,
	);
	await tick();
	await tick();
	const samples = [];
	for (let t = 0; t < TRIALS; t++) {
		const t0 = performance.now();
		for (let r = 0; r < 20; r++) {
			const suf = "u" + r;
			for (let i = 0; i < ROWS_N; i += 10) sigs[i]("row-" + i + "-" + suf);
		}
		samples.push((performance.now() - t0) / 20);
		if (Bun.gc) Bun.gc();
	}
	const ok = container.textContent.includes("row-990-u19");
	console.log(
		"safe-ui update-10th x20   median " + median(samples).toFixed(3) + "ms/round ok=" + ok,
	);
	await handle.dispose();
	container.remove();
}

function reactTree(labs) {
	return React.createElement(
		"div",
		null,
		labs.map((l, i) => React.createElement("div", { key: i }, l)),
	);
}
async function benchReactMount() {
	const container = freshContainer();
	const root = createRoot(container);
	flushSync(() => root.render(reactTree(labels("v0"))));
	const samples = [];
	for (let t = 0; t < TRIALS; t++) {
		const c = freshContainer();
		const rt = createRoot(c);
		const t0 = performance.now();
		flushSync(() => rt.render(reactTree(labels("v0"))));
		samples.push(performance.now() - t0);
		const ok = c.textContent.includes("row-999-v0");
		if (t === 0) console.log("react mount probe ok=" + ok);
		rt.unmount();
		c.remove();
		if (Bun.gc) Bun.gc();
	}
	console.log("react mount-1000(viaDOM) median " + median(samples).toFixed(2) + "ms");
}
function benchReactUpdate() {
	const container = freshContainer();
	const root = createRoot(container);
	flushSync(() => root.render(reactTree(labels("v0"))));
	const samples = [];
	for (let t = 0; t < TRIALS; t++) {
		const t0 = performance.now();
		for (let r = 0; r < 20; r++) {
			const labs = labels("v0");
			for (let i = 0; i < ROWS_N; i += 10) labs[i] = "row-" + i + "-u" + r;
			flushSync(() => root.render(reactTree(labs)));
		}
		samples.push((performance.now() - t0) / 20);
		if (Bun.gc) Bun.gc();
	}
	console.log(
		"react update-10th x20     median " +
			median(samples).toFixed(3) +
			"ms/round ok=" +
			container.textContent.includes("row-990-u19"),
	);
	root.unmount();
	container.remove();
}

async function benchSolid() {
	const { createSignal, createRoot: sRoot } = solid;
	const { insert } = solidWeb;
	let okMount = false;
	const mountSamples = [];
	const updSamples = [];
	for (let t = 0; t < TRIALS; t++) {
		let setAll = null;
		let disposeFn = null;
		const container = freshContainer();
		const t0 = performance.now();
		sRoot((dispose) => {
			disposeFn = dispose;
			const rootEl = document.createElement("div");
			const sigs = labels("v0").map((l) => createSignal(l));
			setAll = (suf) => {
				for (let i = 0; i < ROWS_N; i += 10) sigs[i][1]("row-" + i + "-" + suf);
			};
			for (const [s] of sigs) {
				const d = document.createElement("div");
				insert(d, () => s());
				rootEl.appendChild(d);
			}
			container.appendChild(rootEl);
		});
		const dt = performance.now() - t0;
		await Promise.resolve();
		mountSamples.push(dt);
		if (t === 0) okMount = container.textContent.includes("row-999-v0");
		const u0 = performance.now();
		for (let r = 0; r < 20; r++) {
			setAll("u" + r);
			await Promise.resolve();
		}
		updSamples.push((performance.now() - u0) / 20);
		const ok = container.textContent.includes("row-990-u19");
		if (t === 0) console.log("solid update probe ok=" + ok);
		disposeFn();
		container.remove();
		if (Bun.gc) Bun.gc();
	}
	console.log(
		"solid mount-1000(manual)  median " + median(mountSamples).toFixed(2) + "ms ok=" + okMount,
	);
	console.log(
		"solid update-10th x20     median " +
			median(updSamples).toFixed(3) +
			"ms/round (incl. microtask flush/round)",
	);
}

console.log("=== DOM happy-dom rows=" + ROWS_N + " ===");
await benchSafeMount();
await benchSafeUpdate();
await benchReactMount();
benchReactUpdate();
await benchSolid();
