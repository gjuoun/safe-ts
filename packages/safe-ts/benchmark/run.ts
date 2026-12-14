import * as ef from "./lanes/effect.ts";
import * as nt from "./lanes/native.ts";
import * as st from "./lanes/safe.ts";

const isThenable = (v: unknown) =>
	v !== null &&
	(typeof v === "object" || typeof v === "function") &&
	"then" in v &&
	typeof v.then === "function";

const TRIALS = Number(process.env.TRIALS ?? 5);
const N = Number(process.env.N ?? 20000);
const ROUNDS = 3;

const SCENARIOS = st.names;

const UNTIMED = new Set(["timeoutBound", "delayWait"]);

const ASYNC = new Set(["asyncInSync", "asyncStep5", "timeoutBound", "delayWait"]);

const safeEntry = (name: st.Name) => (ASYNC.has(name) ? st.run(name) : st.runSync(name));
const effectEntry = (name: st.Name) => (ASYNC.has(name) ? ef.run(name) : ef.runSync(name));
const nativeEntry = (name: st.Name) => (ASYNC.has(name) ? nt.run(name) : nt.runSync(name));

let mismatches = 0;
for (const name of SCENARIOS) {
	if (UNTIMED.has(name)) continue;
	const safe = st.show(await safeEntry(name));
	const effect = ef.show(await effectEntry(name));
	const native = nt.show(await nativeEntry(name));
	if (safe !== effect || safe !== native) {
		mismatches++;
		console.log("MISMATCH", name, { safe, effect, native });
	} else {
		console.log("parity", name.padEnd(12), safe);
	}
}
if (mismatches > 0) {
	console.log("parity FAILED");
	process.exit(1);
}

const measure = async (fn: () => unknown) => {
	const step = async () => {
		const v = fn();
		if (isThenable(v)) await v;
	};
	for (let i = 0; i < 3000; i++) await step();
	let best = Number.POSITIVE_INFINITY;
	for (let r = 0; r < ROUNDS; r++) {
		Bun.gc(true);
		const t0 = performance.now();
		for (let i = 0; i < N; i++) await step();
		best = Math.min(best, performance.now() - t0);
	}
	return (best * 1e6) / N;
};

const median = (xs: number[]) => {
	const s = [...xs].sort((a, b) => a - b);
	const mid = Math.floor(s.length / 2);
	const upper = s[mid] ?? 0;
	const lower = s[mid - 1] ?? upper;
	return s.length % 2 === 1 ? upper : (lower + upper) / 2;
};
const fmt = (v: number) => v.toFixed(0);

console.log("");
console.log(
	"scenario      native                    safe-ts                   effect                    safe/native  safe/effect",
);
console.log("-".repeat(118));
let wins = 0;
let losses = 0;
for (const name of SCENARIOS) {
	if (UNTIMED.has(name)) {
		console.log(`${name.padEnd(13)}skipped: waits on a real timer`);
		continue;
	}
	const native: number[] = [];
	const safe: number[] = [];
	const effect: number[] = [];
	for (let t = 0; t < TRIALS; t++) {
		native.push(await measure(() => nativeEntry(name)));
		safe.push(await measure(() => safeEntry(name)));
		effect.push(await measure(() => effectEntry(name)));
	}
	const nm = median(native);
	const sm = median(safe);
	const em = median(effect);
	const overlap =
		Math.max(...safe) >= Math.min(...effect) && Math.max(...effect) >= Math.min(...safe);
	const ratio = sm / em;
	const verdict = overlap ? "noise" : ratio < 1 ? "safe-ts wins" : "effect wins";
	if (!overlap && ratio < 1) wins++;
	if (!overlap && ratio > 1) losses++;
	console.log(
		name.padEnd(13) +
			`${fmt(nm)} [${fmt(Math.min(...native))}-${fmt(Math.max(...native))}]`.padEnd(26) +
			`${fmt(sm)} [${fmt(Math.min(...safe))}-${fmt(Math.max(...safe))}]`.padEnd(26) +
			`${fmt(em)} [${fmt(Math.min(...effect))}-${fmt(Math.max(...effect))}]`.padEnd(26) +
			(sm / nm).toFixed(2).padStart(11) +
			"  " +
			ratio.toFixed(2).padStart(10) +
			"   " +
			verdict,
	);
}
console.log("-".repeat(118));
console.log(
	"safe-ts wins " +
		wins +
		", effect wins " +
		losses +
		", rest within noise  (TRIALS=" +
		TRIALS +
		", N=" +
		N +
		")",
);
