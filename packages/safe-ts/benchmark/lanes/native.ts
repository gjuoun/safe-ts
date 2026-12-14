import type * as st from "./safe.ts";

type SafeName = st.Name;

const STORE: Record<string, string> = { u1: "ada" };

type Result = { ok: true; value: string } | { ok: false };

const ok = (value: string): Result => ({ ok: true, value });
const fail = (): Result => ({ ok: false });

const decodeUser = (raw: unknown): { name?: string } => {
	if (typeof raw !== "object" || raw === null) return {};
	const name = "name" in raw ? raw.name : undefined;
	return typeof name === "string" ? { name } : {};
};

const parseUser = (s: string): { name?: string } | null => {
	try {
		return decodeUser(JSON.parse(s));
	} catch {
		return null;
	}
};

const lookup = (id: string): { hit: true; value: string } | { hit: false; id: string } =>
	id in STORE ? { hit: true, value: STORE[id] } : { hit: false, id };

let flakyN = 0;
const flakyOnce = () => {
	flakyN += 1;
	return flakyN % 3 === 0;
};

export const build: Record<SafeName, () => Result | Promise<Result>> = {
	success: () => {
		const o = parseUser('{"name":"demo"}');
		if (o === null) return fail();
		const n = lookup("u1");
		if (!n.hit) return fail();
		return ok(`${n.value}:${String(o.name)}`);
	},
	recover: () => {
		const o = parseUser('{"name":"demo"}');
		if (o === null) return fail();
		const n = lookup("u2");
		if (!n.hit) return ok(`default:${n.id}`);
		return ok(`${n.value}:${String(o.name)}`);
	},
	earlyExit: () => {
		const o = parseUser('{"name":"demo"}');
		if (o === null) return fail();
		const n = lookup("u2");
		if (!n.hit) return fail();
		return ok("never");
	},
	pure10: () => {
		let sum = 0;
		for (let i = 0; i < 10; i++) sum += 1;
		return ok(String(sum));
	},
	chain10: () => {
		let sum = 0;
		for (let i = 0; i < 10; i++) sum += 1;
		return ok(String(sum));
	},
	chain20: () => {
		let sum = 0;
		for (let i = 0; i < 20; i++) sum += 1;
		return ok(String(sum));
	},
	fusedChain10: () => {
		let sum = 0;
		for (let i = 0; i < 10; i++) sum += 1;
		return ok(String(sum));
	},
	fusedChain20: () => {
		let sum = 0;
		for (let i = 0; i < 20; i++) sum += 1;
		return ok(String(sum));
	},
	thrown: () => {
		try {
			throw new Error("boom");
		} catch {
			return fail();
		}
	},
	asyncInSync: async () => {
		const o = parseUser('{"name":"demo"}');
		if (o === null) return fail();
		const n = await Promise.resolve(STORE.u1);
		return ok(`${n}:${String(o.name)}`);
	},
	asyncStep5: async () => {
		let last = "";
		for (let i = 0; i < 5; i++) last = await Promise.resolve(STORE.u1);
		return ok(last);
	},
	concurrency: async () => {
		const xs = await Promise.all([1, 2, 3, 4]);
		return ok(String(xs.reduce((a, b) => a + b, 0)));
	},
	cleanup: () => {
		const handle = { open: true };
		try {
			return ok(handle.open ? "open" : "closed");
		} finally {
			handle.open = false;
		}
	},
	timeoutBound: () => ok("done"),
	delayWait: () => ok("done"),
	retryFlaky: () => {
		for (let i = 0; i < 3; i++) {
			if (flakyOnce()) return ok("ok");
		}
		return fail();
	},
	retry_timeout: () => {
		for (let i = 0; i < 3; i++) {
			if (flakyOnce()) return ok("ok");
		}
		return fail();
	},
};

export const names = Object.keys(build);
export const run = (n: SafeName) => build[n]();
export const runSync = (n: SafeName) => build[n]();
export const show = (r: Result) => (r.ok ? `ok:${r.value}` : "fail");
