import { describe, expect, test } from "bun:test";
import { Safe as CoreSafe, Runtime } from "@gjuoun/safe-ts";
import { Safe } from "../src/index.ts";

describe("activation", () => {
	test("is the one core object, activated with component", () => {
		expect(Safe).toBe(CoreSafe);
		expect(Object.hasOwn(Safe, "component")).toBe(true);
		expect(Object.hasOwn(CoreSafe, "component")).toBe(true);
		expect(Object.hasOwn(Safe, "call")).toBe(true);
		expect(typeof Safe.call).toBe("function");
	});

	test("keeps every core static working on the same object", () => {
		expect(Runtime.runSync(Safe.ok(1))._tag).toBe("success");
		expect(Runtime.runSync(Safe.call(() => 1))._tag).toBe("success");
		expect(Runtime.runSync(Safe.err("e"))._tag).toBe("fail");
	});

	test("cannot construct a working Safe directly", () => {
		expect(typeof Safe.component).toBe("function");
		expect(Runtime.runSync(new (Safe as unknown as new () => never)())._tag).toBe("die");
	});
});
