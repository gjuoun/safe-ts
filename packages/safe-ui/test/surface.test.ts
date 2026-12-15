import { describe, expect, test } from "bun:test";
import * as core from "@gjuoun/safe-ts";
import * as ui from "../src/index.ts";

const Safe = ui.Safe;
const CoreSafe = core.Safe;
const Runtime = core.Runtime;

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

describe("signal layer home", () => {
	test("is exported by safe-ui, not by the core", () => {
		expect("signal" in core).toBe(false);
		expect("computed" in core).toBe(false);
		expect("task" in core).toBe(false);
		expect("watch" in core).toBe(false);
		expect("batch" in core).toBe(false);
		expect("untrack" in core).toBe(false);
		expect(typeof ui.signal).toBe("function");
		expect(typeof ui.computed).toBe("function");
		expect(typeof ui.task).toBe("function");
		expect(typeof ui.watch).toBe("function");
		expect(typeof ui.batch).toBe("function");
		expect(typeof ui.untrack).toBe("function");
	});
});
