import { expect, test } from "bun:test";
import { Safe, type Scheduler } from "../src/index.ts";
import { signal, task, watch } from "../src/signal.ts";

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

test("task stays dormant without a subscriber", async () => {
	const dep = signal(1);
	let runs = 0;
	const t = task(() => {
		runs++;
		return Safe.ok(dep());
	});
	expect(t()._tag).toBe("initial");
	dep(2);
	await tick();
	await tick();
	expect(runs).toBe(0);
});

test("task starts when the first subscriber arrives", async () => {
	let runs = 0;
	const t = task(() => {
		runs++;
		return Safe.ok(42);
	});
	const unsub = watch(
		() => t(),
		() => {},
	);
	await tick();
	await tick();
	expect(runs).toBe(1);
	expect(t.peek()).toEqual({ _tag: "success", value: 42 });
	unsub();
});

test("task aborts its run when subscriptions drop to zero", async () => {
	let aborted = false;
	const t = task(() =>
		Safe.call((scheduler: Scheduler) => {
			scheduler.onCancel(() => {
				aborted = true;
			});
			return new Promise<void>(() => {});
		}),
	);
	const unsub = watch(
		() => t(),
		() => {},
	);
	await tick();
	expect(t.peek()._tag).toBe("pending");
	unsub();
	await tick();
	expect(aborted).toBe(true);
});

test("task aborts its run when its last subscriber unsubscribes", async () => {
	let aborted = false;
	const t = task(() =>
		Safe.call((scheduler: Scheduler) => {
			scheduler.onCancel(() => {
				aborted = true;
			});
			return new Promise<void>(() => {});
		}),
	);
	const unsub = t.subscribe(() => {});
	t.call();
	await tick();
	expect(t.peek()._tag).toBe("pending");
	unsub();
	await tick();
	expect(aborted).toBe(true);
});

test("task.call runs without subscribers and writes back", async () => {
	const t = task((amount: number) => Safe.ok(amount * 2));
	t.call(21);
	await tick();
	await tick();
	expect(t.peek()).toEqual({ _tag: "success", value: 42 });
});

test("arg tasks do not auto-run on subscription", async () => {
	let runs = 0;
	const t = task((form: string) => {
		runs++;
		return Safe.ok(form);
	});
	const unsub = watch(
		() => t(),
		() => {},
	);
	await tick();
	expect(runs).toBe(0);
	t.call("submitted");
	await tick();
	await tick();
	expect(runs).toBe(1);
	expect(t.peek()).toEqual({ _tag: "success", value: "submitted" });
	unsub();
});

test("task reruns when a dependency signal changes", async () => {
	const userId = signal(1);
	const t = task(() => Safe.ok(userId() * 10));
	const unsub = watch(
		() => t(),
		() => {},
	);
	await tick();
	await tick();
	expect(t.peek()).toEqual({ _tag: "success", value: 10 });
	userId(2);
	await tick();
	await tick();
	expect(t.peek()).toEqual({ _tag: "success", value: 20 });
	unsub();
});

test("pending carries the previous outcome", async () => {
	const gate = signal(1);
	const t = task(() => Safe.ok(gate()));
	const unsub = watch(
		() => t(),
		() => {},
	);
	await tick();
	await tick();
	gate(2);
	expect(t.peek()).toEqual({
		_tag: "pending",
		previous: { _tag: "success", value: 1 },
	});
	await tick();
	await tick();
	expect(t.peek()).toEqual({ _tag: "success", value: 2 });
	unsub();
});

test("task fail lands in the fail arm", async () => {
	const t = task(() => Safe.err("boom"));
	const unsub = watch(
		() => t(),
		() => {},
	);
	await tick();
	await tick();
	expect(t.peek()).toEqual({ _tag: "fail", error: "boom" });
	unsub();
});

test("a superseded run is discarded", async () => {
	const gate = signal(1);
	const t = task(() => Safe.ok(gate()));
	const unsub = watch(
		() => t(),
		() => {},
	);
	await tick();
	await tick();
	gate(2);
	gate(3);
	await tick();
	await tick();
	expect(t.peek()).toEqual({ _tag: "success", value: 3 });
	unsub();
});

test("task dies land in the die arm", async () => {
	const t = task(() =>
		Safe.call((): number => {
			throw new Error("defect");
		}),
	);
	const unsub = watch(
		() => t(),
		() => {},
	);
	await tick();
	await tick();
	const mount = t.peek();
	expect(mount._tag).toBe("die");
	unsub();
});
