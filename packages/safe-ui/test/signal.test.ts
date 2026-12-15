import { expect, test } from "bun:test";
import { batch, computed, signal, untrack, watch } from "../src/signal.ts";

test("signal write then read", () => {
	const count = signal(0);
	expect(count()).toBe(0);
	count(5);
	expect(count()).toBe(5);
});

test("writing the same value does not notify", () => {
	const count = signal(1);
	const seen: number[] = [];
	const unsub = watch(
		() => count(),
		(value) => seen.push(value),
	);
	count(1);
	expect(seen).toEqual([1]);
	unsub();
});

test("computed is lazy and tracks its dependencies", () => {
	const count = signal(1);
	let runs = 0;
	const double = computed(() => {
		runs++;
		return count() * 2;
	});
	expect(runs).toBe(0);
	expect(double()).toBe(2);
	expect(runs).toBe(1);
	expect(double()).toBe(2);
	expect(runs).toBe(1);
	count(3);
	expect(double()).toBe(6);
	expect(runs).toBe(2);
});

test("computed composes from computed", () => {
	const a = signal(1);
	const b = computed(() => a() + 1);
	const c = computed(() => b() * 10);
	expect(c()).toBe(20);
	a(4);
	expect(c()).toBe(50);
});

test("watch fires immediately and on dependency change", () => {
	const count = signal(0);
	const seen: number[] = [];
	const unsub = watch(
		() => count(),
		(value) => seen.push(value),
	);
	expect(seen).toEqual([0]);
	count(1);
	count(2);
	expect(seen).toEqual([0, 1, 2]);
	unsub();
	count(3);
	expect(seen).toEqual([0, 1, 2]);
});

test("watch accepts a signal directly", () => {
	const count = signal(0);
	const seen: number[] = [];
	const unsub = watch(count, (value) => seen.push(value));
	count(7);
	expect(seen).toEqual([0, 7]);
	unsub();
});

test("batch merges writes into one flush", () => {
	const a = signal(1);
	const b = signal(2);
	const seen: number[] = [];
	const unsub = watch(
		() => a() + b(),
		(value) => seen.push(value),
	);
	expect(seen).toEqual([3]);
	batch(() => {
		a(10);
		b(20);
	});
	expect(seen).toEqual([3, 30]);
	unsub();
});

test("diamond dependencies flush each observer once", () => {
	const a = signal(1);
	const b = computed(() => a() + 1);
	const c = computed(() => a() + 2);
	const d = computed(() => b() + c());
	let runs = 0;
	const unsub = watch(
		() => d(),
		() => {
			runs++;
		},
	);
	expect(runs).toBe(1);
	a(10);
	expect(runs).toBe(2);
	unsub();
});

test("circular computed reads throw", () => {
	const a = computed((): number => b() + 1);
	const b = computed((): number => a() + 1);
	expect(() => a()).toThrow();
});

test("peek reads without tracking", () => {
	const count = signal(1);
	const seen: number[] = [];
	const unsub = watch(
		() => count.peek(),
		(value) => seen.push(value),
	);
	count(5);
	expect(seen).toEqual([1]);
	expect(count.peek()).toBe(5);
	unsub();
});

test("untrack reads without registering dependencies", () => {
	const a = signal(1);
	const b = signal(10);
	const seen: number[] = [];
	const unsub = watch(
		() => a() + untrack(() => b()),
		(value) => seen.push(value),
	);
	expect(seen).toEqual([11]);
	b(20);
	expect(seen).toEqual([11]);
	a(2);
	expect(seen).toEqual([11, 22]);
	unsub();
});

test("watch retracks dynamic dependencies", () => {
	const toggle = signal(true);
	const a = signal(1);
	const b = signal(100);
	const seen: number[] = [];
	const unsub = watch(
		() => (toggle() ? a() : b()),
		(value) => seen.push(value),
	);
	expect(seen).toEqual([1]);
	b(200);
	expect(seen).toEqual([1]);
	toggle(false);
	expect(seen).toEqual([1, 200]);
	a(2);
	expect(seen).toEqual([1, 200]);
	unsub();
});

test("subscribe notifies on change only", () => {
	const count = signal(1);
	const seen: number[] = [];
	const unsub = count.subscribe((value) => seen.push(value));
	count(2);
	count(3);
	expect(seen).toEqual([2, 3]);
	unsub();
	count(4);
	expect(seen).toEqual([2, 3]);
});

test("writing inside a watcher callback settles in the same flush loop", () => {
	const a = signal(1);
	const b = signal(1);
	const seen: number[] = [];
	const unsubA = watch(
		() => a(),
		(value) => {
			seen.push(value);
			if (value === 1) b(2);
		},
	);
	const unsubB = watch(
		() => a() + b(),
		(value) => seen.push(value),
	);
	expect(seen).toEqual([1, 3]);
	a(5);
	expect(seen).toEqual([1, 3, 5, 7]);
	unsubA();
	unsubB();
});

test("signal equals option suppresses equal writes", () => {
	const items = signal<number[]>([1, 2], {
		equals: (prev, next) => prev.length === next.length && prev.every((v, i) => v === next[i]),
	});
	const seen: number[] = [];
	const unsub = watch(
		() => items().length,
		(value) => seen.push(value),
	);
	items([1, 2]);
	expect(seen).toEqual([2]);
	items([3]);
	expect(seen).toEqual([2, 1]);
	unsub();
});

test("computed equals suppresses downstream on equal recompute", () => {
	const count = signal(1);
	const parity = computed(() => count() % 2);
	const seen: number[] = [];
	const unsub = watch(
		() => parity(),
		(value) => seen.push(value),
	);
	count(3);
	count(5);
	expect(seen).toEqual([1]);
	count(2);
	expect(seen).toEqual([1, 0]);
	unsub();
});

test("computed equals option with custom comparator", () => {
	const items = signal<number[]>([1]);
	const copy = computed(() => [...items()], {
		equals: (prev, next) => prev.length === next.length && prev.every((v, i) => v === next[i]),
	});
	const seen: number[] = [];
	const unsub = watch(
		() => copy(),
		(value) => seen.push(value.length),
	);
	items([1]);
	items([2]);
	expect(seen).toEqual([1, 1]);
	items([2]);
	expect(seen).toEqual([1, 1]);
	items([1, 2, 3]);
	expect(seen).toEqual([1, 1, 3]);
	unsub();
});

test("downstream chains still propagate through a suppressed computed", () => {
	const count = signal(1);
	const parity = computed(() => count() % 2);
	const label = computed(() => `parity:${parity()}`);
	const seen: string[] = [];
	const unsub = watch(
		() => label(),
		(value) => seen.push(value),
	);
	count(3);
	expect(seen).toEqual(["parity:1"]);
	count(4);
	expect(seen).toEqual(["parity:1", "parity:0"]);
	unsub();
});
