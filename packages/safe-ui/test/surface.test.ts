import { describe, expect, test } from "bun:test";
import { Safe as CoreSafe, Runtime } from "@gjuoun/safe-ts";
import { Safe } from "../src/index.ts";

describe("extend", () => {
	test("is a copy of the core statics, not the core object", () => {
		expect(Safe).not.toBe(CoreSafe);
		expect(Object.hasOwn(Safe, "component")).toBe(true);
		expect(Object.hasOwn(Safe, "call")).toBe(false);
		expect(typeof Safe.call).toBe("function");
	});

	test("leaves the core Safe untouched", () => {
		expect(Object.hasOwn(CoreSafe, "component")).toBe(false);
		expect((CoreSafe as unknown as { component?: unknown }).component).toBeUndefined();
	});

	test("keeps every core static reachable through the prototype chain", () => {
		expect(Runtime.runSync(Safe.ok(1))._tag).toBe("success");
		expect(Runtime.runSync(Safe.call(() => 1))._tag).toBe("success");
		expect(Runtime.runSync(Safe.err("e"))._tag).toBe("fail");
	});

	test("composes by extending again", () => {
		const Both = Safe.extend(Safe, { extra: 1 });
		expect(Both).not.toBe(Safe);
		expect(Both.component).toBe(Safe.component);
		expect(Both.extra).toBe(1);
		expect(typeof Both.call).toBe("function");
	});

	test("is an object, not a constructor", () => {
		expect(typeof Safe).toBe("object");
		expect(() => new (Safe as unknown as new () => unknown)()).toThrow();
	});
});
