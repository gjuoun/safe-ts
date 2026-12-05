import { type Signal, signal } from "@gjuoun/safe-ts";

const RAW = Symbol("safe-ui.store.raw");
const KEYS = Symbol("safe-ui.store.keys");

type RawStore = Record<PropertyKey, unknown>;

const nodeTables = new WeakMap<object, Map<PropertyKey, Signal<number>>>();
const proxies = new WeakMap<object, object>();

const isWrappable = (value: unknown): value is object =>
	typeof value === "object" && value !== null;

const isArrayIndex = (key: PropertyKey): boolean =>
	typeof key === "string" &&
	key !== "" &&
	String(Number(key)) === key &&
	Number.isInteger(Number(key)) &&
	Number(key) >= 0;

function getNode(target: object, key: PropertyKey): Signal<number> {
	let table = nodeTables.get(target);
	if (table === undefined) {
		table = new Map();
		nodeTables.set(target, table);
	}
	let node = table.get(key);
	if (node === undefined) {
		node = signal(0);
		table.set(key, node);
	}
	return node;
}

function bump(target: object, key: PropertyKey): void {
	const node = getNode(target, key);
	node(node.peek() + 1);
}

const rawOf = (value: unknown): unknown =>
	isWrappable(value) ? ((value as RawStore)[RAW] ?? value) : value;

function wrap(value: unknown): unknown {
	if (!isWrappable(value)) return value;
	if ((value as RawStore)[RAW] !== undefined) return value;
	const existing = proxies.get(value);
	if (existing !== undefined) return existing;
	const proxy = new Proxy(value, traps);
	proxies.set(value, proxy);
	return proxy;
}

const traps: ProxyHandler<object> = {
	get(target, key, receiver) {
		if (key === RAW) return target;
		getNode(target, key)();
		return wrap(Reflect.get(target, key, receiver));
	},
	has(target, key) {
		getNode(target, key)();
		return Reflect.has(target, key);
	},
	ownKeys(target) {
		getNode(target, KEYS)();
		return Reflect.ownKeys(target);
	},
	set(target, key, value) {
		const raw = rawOf(value);
		const growsLength = Array.isArray(target) && isArrayIndex(key) && Number(key) >= target.length;
		const had = Reflect.has(target, key);
		const prev = Reflect.get(target, key);
		const ok = Reflect.set(target, key, raw);
		if (had && Object.is(prev, raw)) return ok;
		bump(target, key);
		if (!had) bump(target, KEYS);
		if (growsLength) bump(target, "length");
		return ok;
	},
	deleteProperty(target, key) {
		const had = Reflect.has(target, key);
		const ok = Reflect.deleteProperty(target, key);
		if (had) {
			bump(target, key);
			bump(target, KEYS);
		}
		return ok;
	},
};

export function store<T extends object>(initial: T): T {
	return wrap(initial) as T;
}

export function unwrap<T>(value: T): T {
	const seen = new Set<object>();
	const clone = (input: unknown): unknown => {
		if (!isWrappable(input)) return input;
		const raw = (input as RawStore)[RAW] ?? input;
		if (seen.has(raw)) return raw;
		seen.add(raw);
		if (Array.isArray(raw)) {
			const out: unknown[] = [];
			for (const item of raw) out.push(clone(item));
			return out;
		}
		const out: Record<string, unknown> = {};
		for (const [k, v] of Object.entries(raw)) out[k] = clone(v);
		return out;
	};
	return clone(value) as T;
}
