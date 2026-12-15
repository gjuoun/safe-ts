import { createEffect, createMemo, createRoot, createSignal, batch as solidBatch } from "solid-js";
import { batch, computed, signal, watch } from "../src/index.ts";

const TRIALS = Number(process.env.TRIALS || 5);
const N = Number(process.env.N || 50000);
let sink = 0;

async function measure(name, fn, n) {
	const probeAcc = await fn(1000);
	const samples = [];
	for (let t = 0; t < TRIALS; t++) {
		const t0 = performance.now();
		const acc = await fn(n);
		samples.push(performance.now() - t0);
		sink += acc;
		if (globalThis.Bun && Bun.gc) Bun.gc();
	}
	samples.sort((a, b) => a - b);
	const med = samples[Math.floor(samples.length / 2)];
	console.log(
		name.padEnd(36) +
			" median " +
			med.toFixed(2) +
			"ms  min " +
			samples[0].toFixed(2) +
			"ms  " +
			((med * 1e6) / n).toFixed(1) +
			" ns/op  probeAcc=" +
			probeAcc,
	);
}

function pullDeepSafe(n) {
	const s = signal(0);
	let prev = s;
	for (let i = 0; i < 10; i++) {
		const p = prev;
		prev = computed(() => p() + 1);
	}
	let acc = 0;
	for (let i = 1; i <= n; i++) {
		s(i);
		acc += prev();
	}
	return acc;
}
function pullDeepSolid(n) {
	let acc = 0;
	createRoot((dispose) => {
		const [s, setS] = createSignal(0);
		let prev = s;
		for (let i = 0; i < 10; i++) {
			const p = prev;
			prev = createMemo(() => p() + 1);
		}
		for (let i = 1; i <= n; i++) {
			setS(i);
			acc += prev();
		}
		dispose();
	});
	return acc;
}
function pullDiaSafe(n) {
	const s = signal(0);
	const a = computed(() => s() * 2);
	const b = computed(() => s() + 1);
	let acc = 0;
	for (let i = 1; i <= n; i++) {
		s(i);
		acc += a() + b();
	}
	return acc;
}
function pullDiaSolid(n) {
	let acc = 0;
	createRoot((dispose) => {
		const [s, setS] = createSignal(0);
		const a = createMemo(() => s() * 2);
		const b = createMemo(() => s() + 1);
		for (let i = 1; i <= n; i++) {
			setS(i);
			acc += a() + b();
		}
		dispose();
	});
	return acc;
}

async function pushSafe(n) {
	const s = signal(0);
	let acc = 0;
	watch(s, (v) => {
		acc += v;
	});
	for (let i = 1; i <= n; i++) s(i);
	return acc;
}
async function pushSolid(n) {
	let acc = 0;
	let fin = 0;
	await new Promise((res) => {
		createRoot((dispose) => {
			const [s, setS] = createSignal(0);
			createEffect(() => {
				acc += s();
			});
			(async () => {
				for (let i = 1; i <= n; i++) {
					setS(i);
					await Promise.resolve();
				}
				fin = acc;
				dispose();
				res(null);
			})();
		});
	});
	return fin;
}

async function fanSafe(n) {
	const s = signal(0);
	let acc = 0;
	for (let i = 0; i < 100; i++)
		watch(s, (v) => {
			acc += v;
		});
	for (let i = 1; i <= n; i++) s(i);
	return acc;
}
async function fanSolid(n) {
	let acc = 0;
	let fin = 0;
	await new Promise((res) => {
		createRoot((dispose) => {
			const [s, setS] = createSignal(0);
			for (let i = 0; i < 100; i++)
				createEffect(() => {
					acc += s();
				});
			(async () => {
				for (let i = 1; i <= n; i++) {
					setS(i);
					await Promise.resolve();
				}
				fin = acc;
				dispose();
				res(null);
			})();
		});
	});
	return fin;
}

async function batchSafe(n) {
	const s = signal(0);
	let acc = 0;
	watch(s, (v) => {
		acc += v;
	});
	const rounds = Math.ceil(n / 100);
	for (let r = 0; r < rounds; r++)
		batch(() => {
			for (let i = 1; i <= 100; i++) s(r * 100 + i);
		});
	return acc;
}
async function batchSolid(n) {
	let acc = 0;
	let fin = 0;
	await new Promise((res) => {
		createRoot((dispose) => {
			const [s, setS] = createSignal(0);
			createEffect(() => {
				acc += s();
			});
			(async () => {
				const rounds = Math.ceil(n / 100);
				for (let r = 0; r < rounds; r++) {
					solidBatch(() => {
						for (let i = 1; i <= 100; i++) setS(r * 100 + i);
					});
					await Promise.resolve();
				}
				fin = acc;
				dispose();
				res(null);
			})();
		});
	});
	return fin;
}

console.log("=== reactivity pull (sync read) N=" + N + " ===");
await measure("pull deep-chain-10 safe-ui", pullDeepSafe, N);
await measure("pull deep-chain-10 solid", pullDeepSolid, N);
await measure("pull diamond safe-ui", pullDiaSafe, N);
await measure("pull diamond solid", pullDiaSolid, N);
console.log("=== reactivity push (notify per write) ===");
await measure("push write+notify safe-ui", pushSafe, N);
await measure("push write+effect solid", pushSolid, N);
console.log("=== fanout-100 push N=" + Math.floor(N / 10) + " ===");
await measure("fanout-100 safe-ui", fanSafe, Math.floor(N / 10));
await measure("fanout-100 solid", fanSolid, Math.floor(N / 10));
console.log("=== batch-100-writes ===");
await measure("batch-100 safe-ui", batchSafe, N);
await measure("batch-100 solid", batchSolid, N);
console.log("final sink=" + sink);
