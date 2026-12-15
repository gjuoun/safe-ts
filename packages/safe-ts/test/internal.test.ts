import { describe, expect, test } from "bun:test";
import { addFinalizer, closeCtx, deriveCtx, newCtx } from "../src/internal.ts";
import { Outcome } from "../src/outcome.ts";

describe("finalizer owner", () => {
	test("closes LIFO and reports closed", () => {
		const ctx = newCtx();
		const order: string[] = [];
		addFinalizer(ctx, () => {
			order.push("first");
		});
		addFinalizer(ctx, () => {
			order.push("second");
		});
		expect(closeCtx(ctx, Outcome.succeed(1))).toEqual(Outcome.succeed(1));
		expect(order).toEqual(["second", "first"]);
		expect(ctx.owner.closed).toBe(true);
	});

	test("refuses a finalizer added after close", () => {
		const ctx = newCtx();
		closeCtx(ctx, Outcome.succeed(2));
		expect(() => addFinalizer(ctx, () => {})).toThrow();
	});

	test("a derived ctx shares the owner, so one close covers both", () => {
		const root = newCtx();
		const inner = deriveCtx(root);
		const order: string[] = [];
		addFinalizer(root, () => {
			order.push("root");
		});
		addFinalizer(inner, () => {
			order.push("inner");
		});
		expect(inner.owner).toBe(root.owner);
		closeCtx(inner, Outcome.succeed(3));
		expect(order).toEqual(["inner", "root"]);
		expect(root.owner.closed).toBe(true);
	});
});
