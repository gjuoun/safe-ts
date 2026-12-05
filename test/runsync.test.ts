import { describe, expect, test } from "bun:test";
import { Outcome } from "../src/outcome.ts";
import { Runtime } from "../src/runtime.ts";
import { Safe } from "../src/safe.ts";

describe("Runtime.runSync", () => {
	test("returns a sync program's outcome without a promise", () => {
		const exit = Runtime.runSync(
			Safe.try(function* () {
				const a = yield* Safe.ok(2);
				return a * 3;
			}),
		);
		expect(exit).toEqual(Outcome.succeed(6));
	});

	test("runs sync finalizers on the way out", () => {
		const order: string[] = [];
		const exit = Runtime.runSync(
			Safe.try(function* () {
				yield* Safe.defer(() => {
					order.push("released");
				});
				return 1;
			}),
		);
		expect(exit).toEqual(Outcome.succeed(1));
		expect(order).toEqual(["released"]);
	});

	test("refuses a program that goes async", () => {
		const s = Safe.try(function* () {
			return yield* Safe.call(async () => 1);
		});
		expect(() => Runtime.runSync(s)).toThrow(TypeError);
	});
});
