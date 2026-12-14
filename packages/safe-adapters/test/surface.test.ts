import { describe, expect, test } from "bun:test";
import { Errors, Pipe, Runtime, Safe } from "@gjuoun/safe-ts";
import { Type } from "@sinclair/typebox";
import type { ValueError } from "@sinclair/typebox/errors";
import * as arkModule from "arktype";
import * as v from "valibot";
import { z } from "zod";
import type { ArkParse } from "../src/arktype.ts";
import * as ArkModule from "../src/arktype.ts";
import * as TypeBoxModule from "../src/typebox.ts";
import * as ValibotModule from "../src/valibot.ts";
import * as ZodModule from "../src/zod.ts";

interface User {
	readonly id: string;
	readonly name: string;
}

const good: User = { id: "u-1", name: "Jun" };
const bad: unknown = { id: 1 };

describe("zod", () => {
	const User_ = ZodModule.Safe.zod(z.strictObject({ id: z.string(), name: z.string() }));

	test("decodes a valid payload", () => {
		const exit = Runtime.runSync(User_(good));
		if (exit._tag !== "success") throw new Error(`expected success, got ${exit._tag}`);
		expect(exit.value).toEqual(good);
	});

	test("does not parse until Runtime.run", () => {
		let parses = 0;
		const counted = z.custom<string>(() => {
			parses += 1;
			return true;
		});
		const pending = ZodModule.Safe.zod(counted)("x");
		expect(parses).toBe(0);
		const exit = Runtime.runSync(pending);
		expect(exit._tag).toBe("success");
		expect(parses).toBe(1);
	});

	test("fails with the ZodInvalid tag and nothing else", () => {
		const exit = Runtime.runSync(User_(bad));
		if (exit._tag !== "fail") throw new Error(`expected fail, got ${exit._tag}`);
		expect(Object.keys(exit.error)).toEqual(["ZodInvalid"]);
	});

	test("Pipe.catchTag recovers the payload", () => {
		const exit = Runtime.runSync(
			Pipe.catchTag("ZodInvalid", (payload) => Safe.ok(payload.message))(User_(bad)),
		);
		if (exit._tag !== "success") throw new Error(`expected success, got ${exit._tag}`);
		expect(exit.value).toContain("id: Invalid input: expected string");
	});

	test("keeps the ZodError with its issues", () => {
		const exit = Runtime.runSync(User_(bad));
		if (exit._tag !== "fail") throw new Error(`expected fail, got ${exit._tag}`);
		const raw: z.ZodError = exit.error.ZodInvalid.raw;
		expect(raw.issues.map((issue) => issue.path.join("."))).toContain("id");
	});

	test("the message names the offending field", () => {
		const exit = Runtime.runSync(User_(bad));
		if (exit._tag !== "fail") throw new Error(`expected fail, got ${exit._tag}`);
		expect(exit.error.ZodInvalid.message).toContain("id: Invalid input: expected string");
	});

	test("Errors.render prints the tag and the message", () => {
		const exit = Runtime.runSync(User_(bad));
		if (exit._tag !== "fail") throw new Error(`expected fail, got ${exit._tag}`);
		const line = Errors.render(exit.error);
		expect(line.startsWith("error: ZodInvalid")).toBe(true);
		expect(line).not.toContain("[object Object]");
		expect(line).not.toContain("caused by:");
	});

	test("a throwing schema dies instead of failing", () => {
		const boom = z.custom<string>(() => {
			throw new Error("library bug");
		});
		expect(Runtime.runSync(ZodModule.Safe.zod(boom)("x"))._tag).toBe("die");
	});

	test("activates the one core Safe", () => {
		expect(ZodModule.Safe).toBe(Safe);
		expect(Object.hasOwn(ZodModule.Safe, "call")).toBe(true);
		expect(Object.hasOwn(ZodModule.Safe, "zod")).toBe(true);
		expect(Object.hasOwn(Safe, "zod")).toBe(true);
		expect(typeof ZodModule.Safe.call).toBe("function");
		expect(Runtime.runSync(ZodModule.Safe.call(() => 1))._tag).toBe("success");
	});
});

describe("valibot", () => {
	const User_ = ValibotModule.Safe.valibot(v.object({ id: v.string(), name: v.string() }));

	test("decodes a valid payload", () => {
		const exit = Runtime.runSync(User_(good));
		if (exit._tag !== "success") throw new Error(`expected success, got ${exit._tag}`);
		expect(exit.value).toEqual(good);
	});

	test("does not parse until Runtime.run", () => {
		let checks = 0;
		const counted = v.pipe(
			v.string(),
			v.check(() => {
				checks += 1;
				return true;
			}),
		);
		const pending = ValibotModule.Safe.valibot(counted)("x");
		expect(checks).toBe(0);
		const exit = Runtime.runSync(pending);
		expect(exit._tag).toBe("success");
		expect(checks).toBe(1);
	});

	test("fails with the ValibotInvalid tag and nothing else", () => {
		const exit = Runtime.runSync(User_(bad));
		if (exit._tag !== "fail") throw new Error(`expected fail, got ${exit._tag}`);
		expect(Object.keys(exit.error)).toEqual(["ValibotInvalid"]);
	});

	test("Pipe.catchTag recovers the payload", () => {
		const exit = Runtime.runSync(
			Pipe.catchTag("ValibotInvalid", (payload) => Safe.ok(payload.message))(User_(bad)),
		);
		if (exit._tag !== "success") throw new Error(`expected success, got ${exit._tag}`);
		expect(exit.value).toContain("id: Invalid type: Expected string");
	});

	test("keeps the BaseIssue array from safeParse", () => {
		const exit = Runtime.runSync(User_(bad));
		if (exit._tag !== "fail") throw new Error(`expected fail, got ${exit._tag}`);
		const raw: readonly v.BaseIssue<unknown>[] = exit.error.ValibotInvalid.raw;
		expect(raw.map((issue) => (issue.path ?? []).map((part) => part.key).join("."))).toContain(
			"id",
		);
	});

	test("the message names the offending field", () => {
		const exit = Runtime.runSync(User_(bad));
		if (exit._tag !== "fail") throw new Error(`expected fail, got ${exit._tag}`);
		expect(exit.error.ValibotInvalid.message).toContain("id: Invalid type: Expected string");
	});

	test("Errors.render prints the tag and the message", () => {
		const exit = Runtime.runSync(User_(bad));
		if (exit._tag !== "fail") throw new Error(`expected fail, got ${exit._tag}`);
		const line = Errors.render(exit.error);
		expect(line.startsWith("error: ValibotInvalid")).toBe(true);
		expect(line).not.toContain("[object Object]");
		expect(line).not.toContain("caused by:");
	});

	test("a throwing schema dies instead of failing", () => {
		const boom = v.pipe(
			v.string(),
			v.check(() => {
				throw new Error("library bug");
			}),
		);
		expect(Runtime.runSync(ValibotModule.Safe.valibot(boom)("x"))._tag).toBe("die");
	});

	test("runs an async check instead of skipping it", async () => {
		let checks = 0;
		const schema = v.pipeAsync(
			v.string(),
			v.checkAsync(async () => {
				checks += 1;
				return false;
			}),
		);
		const exit = await Runtime.run(ValibotModule.Safe.valibot(schema)("x"));
		expect(checks).toBe(1);
		expect(exit._tag).toBe("fail");
	});

	test("an async schema is a loud failure under runSync", () => {
		const schema = v.pipeAsync(
			v.string(),
			v.checkAsync(async () => true),
		);
		expect(() => Runtime.runSync(ValibotModule.Safe.valibot(schema)("x"))).toThrow(/went async/);
	});

	test("activates the one core Safe", () => {
		expect(ValibotModule.Safe).toBe(Safe);
		expect(Object.hasOwn(ValibotModule.Safe, "call")).toBe(true);
		expect(Object.hasOwn(ValibotModule.Safe, "valibot")).toBe(true);
		expect(Object.hasOwn(Safe, "valibot")).toBe(true);
		expect(typeof ValibotModule.Safe.call).toBe("function");
	});
});

describe("arktype", () => {
	const User_ = ArkModule.Safe.arktype(arkModule.type({ id: "string", name: "string" }));

	test("decodes a valid payload", () => {
		const exit = Runtime.runSync(User_(good));
		if (exit._tag !== "success") throw new Error(`expected success, got ${exit._tag}`);
		expect(exit.value).toEqual(good);
	});

	test("does not parse until Runtime.run", () => {
		let calls = 0;
		const counted: ArkParse<User> = (input) => {
			calls += 1;
			return arkModule.type({ id: "string", name: "string" })(input);
		};
		const pending = ArkModule.Safe.arktype(counted)(good);
		expect(calls).toBe(0);
		const exit = Runtime.runSync(pending);
		expect(exit._tag).toBe("success");
		expect(calls).toBe(1);
	});

	test("fails with the ArkInvalid tag and nothing else", () => {
		const exit = Runtime.runSync(User_(bad));
		if (exit._tag !== "fail") throw new Error(`expected fail, got ${exit._tag}`);
		expect(Object.keys(exit.error)).toEqual(["ArkInvalid"]);
	});

	test("Pipe.catchTag recovers the payload", () => {
		const exit = Runtime.runSync(
			Pipe.catchTag("ArkInvalid", (payload) => Safe.ok(payload.message))(User_(bad)),
		);
		if (exit._tag !== "success") throw new Error(`expected success, got ${exit._tag}`);
		expect(exit.value).toContain("id: must be a string");
	});

	test("keeps the ArkErrors instance", () => {
		const exit = Runtime.runSync(User_(bad));
		if (exit._tag !== "fail") throw new Error(`expected fail, got ${exit._tag}`);
		const raw: InstanceType<typeof arkModule.type.errors> = exit.error.ArkInvalid.raw;
		expect([...raw].map((error) => error.path.join("."))).toContain("id");
	});

	test("the message names the offending field", () => {
		const exit = Runtime.runSync(User_(bad));
		if (exit._tag !== "fail") throw new Error(`expected fail, got ${exit._tag}`);
		expect(exit.error.ArkInvalid.message).toContain("id: must be a string");
	});

	test("Errors.render prints the tag and the message", () => {
		const exit = Runtime.runSync(User_(bad));
		if (exit._tag !== "fail") throw new Error(`expected fail, got ${exit._tag}`);
		const line = Errors.render(exit.error);
		expect(line.startsWith("error: ArkInvalid")).toBe(true);
		expect(line).not.toContain("[object Object]");
		expect(line).not.toContain("caused by:");
	});

	test("a throwing schema dies instead of failing", () => {
		const boom: ArkParse<string> = () => {
			throw new Error("library bug");
		};
		expect(Runtime.runSync(ArkModule.Safe.arktype(boom)("x"))._tag).toBe("die");
	});

	test("activates the one core Safe", () => {
		expect(ArkModule.Safe).toBe(Safe);
		expect(Object.hasOwn(ArkModule.Safe, "call")).toBe(true);
		expect(Object.hasOwn(ArkModule.Safe, "arktype")).toBe(true);
		expect(Object.hasOwn(Safe, "arktype")).toBe(true);
		expect(typeof ArkModule.Safe.call).toBe("function");
	});
});

describe("typebox", () => {
	const schema = Type.Object({ id: Type.String(), name: Type.String() });
	const User_ = TypeBoxModule.Safe.typebox(schema);

	test("decodes a valid payload", () => {
		const exit = Runtime.runSync(User_(good));
		if (exit._tag !== "success") throw new Error(`expected success, got ${exit._tag}`);
		expect(exit.value).toEqual(good);
	});

	test("does not touch the schema until Runtime.run", () => {
		const broken = Type.Unsafe({ "~kind": "Nope" });
		const pending = TypeBoxModule.Safe.typebox(broken)(1);
		expect(pending._tag).toBe("Safe");
		expect(Runtime.runSync(pending)._tag).toBe("die");
	});

	test("fails with the TypeBoxInvalid tag and nothing else", () => {
		const exit = Runtime.runSync(User_(bad));
		if (exit._tag !== "fail") throw new Error(`expected fail, got ${exit._tag}`);
		expect(Object.keys(exit.error)).toEqual(["TypeBoxInvalid"]);
	});

	test("Pipe.catchTag recovers the payload", () => {
		const exit = Runtime.runSync(
			Pipe.catchTag("TypeBoxInvalid", (payload) => Safe.ok(payload.message))(User_(bad)),
		);
		if (exit._tag !== "success") throw new Error(`expected success, got ${exit._tag}`);
		expect(exit.value).toContain("/id: Expected string");
	});

	test("keeps the ValueError list from Value.Errors", () => {
		const exit = Runtime.runSync(User_(bad));
		if (exit._tag !== "fail") throw new Error(`expected fail, got ${exit._tag}`);
		const raw: readonly ValueError[] = exit.error.TypeBoxInvalid.raw;
		expect(raw.map((error) => error.path)).toContain("/id");
	});

	test("the message names the offending field as a JSON Pointer", () => {
		const exit = Runtime.runSync(User_(bad));
		if (exit._tag !== "fail") throw new Error(`expected fail, got ${exit._tag}`);
		expect(exit.error.TypeBoxInvalid.message).toContain("/id: Expected string");
	});

	test("Errors.render prints the tag and the message", () => {
		const exit = Runtime.runSync(User_(bad));
		if (exit._tag !== "fail") throw new Error(`expected fail, got ${exit._tag}`);
		const line = Errors.render(exit.error);
		expect(line.startsWith("error: TypeBoxInvalid")).toBe(true);
		expect(line).not.toContain("[object Object]");
		expect(line).not.toContain("caused by:");
	});

	test("a broken schema dies instead of failing", () => {
		const broken = Type.Unsafe({ "~kind": "Nope" });
		expect(Runtime.runSync(TypeBoxModule.Safe.typebox(broken)(1))._tag).toBe("die");
	});

	test("a transform decodes to its decoded type", () => {
		const schema = Type.Transform(Type.String())
			.Decode((value: string) => value.length)
			.Encode((value: number) => String(value));
		const exit = Runtime.runSync(TypeBoxModule.Safe.typebox(schema)("abc"));
		if (exit._tag !== "success") throw new Error(`expected success, got ${exit._tag}`);
		const length: number = exit.value;
		expect(length).toBe(3);
	});

	test("a throwing transform decode dies", () => {
		const schema = Type.Transform(Type.String())
			.Decode(() => {
				throw new Error("decode blew up");
			})
			.Encode((value: number) => String(value));
		expect(Runtime.runSync(TypeBoxModule.Safe.typebox(schema)("abc"))._tag).toBe("die");
	});

	test("activates the one core Safe", () => {
		expect(TypeBoxModule.Safe).toBe(Safe);
		expect(Object.hasOwn(TypeBoxModule.Safe, "call")).toBe(true);
		expect(Object.hasOwn(TypeBoxModule.Safe, "typebox")).toBe(true);
		expect(Object.hasOwn(Safe, "typebox")).toBe(true);
		expect(typeof TypeBoxModule.Safe.call).toBe("function");
	});
});
