import { describe, expect, test } from "bun:test";
import { Safe as CoreSafe, Errors, Pipe, Runtime } from "@gjuoun/safe-ts";
import { Type } from "@sinclair/typebox";
import type { ValueError } from "@sinclair/typebox/errors";
import { type as ark } from "arktype";
import * as v from "valibot";
import { z } from "zod";
import { type ArkParse, Safe as ArkSafe } from "../src/arktype.ts";
import { Safe as TypeBoxSafe } from "../src/typebox.ts";
import { Safe as ValibotSafe } from "../src/valibot.ts";
import { Safe as ZodSafe } from "../src/zod.ts";

interface User {
	readonly id: string;
	readonly name: string;
}

const good: User = { id: "u-1", name: "Jun" };
const bad: unknown = { id: 1 };

describe("zod", () => {
	const User_ = ZodSafe.zod(z.strictObject({ id: z.string(), name: z.string() }));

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
		const pending = ZodSafe.zod(counted)("x");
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
			Pipe.catchTag("ZodInvalid", (payload) => CoreSafe.ok(payload.message))(User_(bad)),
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
		expect(Runtime.runSync(ZodSafe.zod(boom)("x"))._tag).toBe("die");
	});

	test("activates the one core Safe", () => {
		expect(ZodSafe).toBe(CoreSafe);
		expect(Object.hasOwn(ZodSafe, "call")).toBe(true);
		expect(Object.hasOwn(ZodSafe, "zod")).toBe(true);
		expect(Object.hasOwn(CoreSafe, "zod")).toBe(true);
		expect(typeof ZodSafe.call).toBe("function");
		expect(Runtime.runSync(ZodSafe.call(() => 1))._tag).toBe("success");
	});
});

describe("valibot", () => {
	const User_ = ValibotSafe.valibot(v.object({ id: v.string(), name: v.string() }));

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
		const pending = ValibotSafe.valibot(counted)("x");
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
			Pipe.catchTag("ValibotInvalid", (payload) => CoreSafe.ok(payload.message))(User_(bad)),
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
		expect(Runtime.runSync(ValibotSafe.valibot(boom)("x"))._tag).toBe("die");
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
		const exit = await Runtime.run(ValibotSafe.valibot(schema)("x"));
		expect(checks).toBe(1);
		expect(exit._tag).toBe("fail");
	});

	test("an async schema is a loud failure under runSync", () => {
		const schema = v.pipeAsync(
			v.string(),
			v.checkAsync(async () => true),
		);
		expect(() => Runtime.runSync(ValibotSafe.valibot(schema)("x"))).toThrow(/went async/);
	});

	test("activates the one core Safe", () => {
		expect(ValibotSafe).toBe(CoreSafe);
		expect(Object.hasOwn(ValibotSafe, "call")).toBe(true);
		expect(Object.hasOwn(ValibotSafe, "valibot")).toBe(true);
		expect(Object.hasOwn(CoreSafe, "valibot")).toBe(true);
		expect(typeof ValibotSafe.call).toBe("function");
	});
});

describe("arktype", () => {
	const User_ = ArkSafe.arktype(ark({ id: "string", name: "string" }));

	test("decodes a valid payload", () => {
		const exit = Runtime.runSync(User_(good));
		if (exit._tag !== "success") throw new Error(`expected success, got ${exit._tag}`);
		expect(exit.value).toEqual(good);
	});

	test("does not parse until Runtime.run", () => {
		let calls = 0;
		const counted: ArkParse<User> = (input) => {
			calls += 1;
			return ark({ id: "string", name: "string" })(input);
		};
		const pending = ArkSafe.arktype(counted)(good);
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
			Pipe.catchTag("ArkInvalid", (payload) => CoreSafe.ok(payload.message))(User_(bad)),
		);
		if (exit._tag !== "success") throw new Error(`expected success, got ${exit._tag}`);
		expect(exit.value).toContain("id: must be a string");
	});

	test("keeps the ArkErrors instance", () => {
		const exit = Runtime.runSync(User_(bad));
		if (exit._tag !== "fail") throw new Error(`expected fail, got ${exit._tag}`);
		const raw: InstanceType<typeof ark.errors> = exit.error.ArkInvalid.raw;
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
		expect(Runtime.runSync(ArkSafe.arktype(boom)("x"))._tag).toBe("die");
	});

	test("activates the one core Safe", () => {
		expect(ArkSafe).toBe(CoreSafe);
		expect(Object.hasOwn(ArkSafe, "call")).toBe(true);
		expect(Object.hasOwn(ArkSafe, "arktype")).toBe(true);
		expect(Object.hasOwn(CoreSafe, "arktype")).toBe(true);
		expect(typeof ArkSafe.call).toBe("function");
	});
});

describe("typebox", () => {
	const schema = Type.Object({ id: Type.String(), name: Type.String() });
	const User_ = TypeBoxSafe.typebox(schema);

	test("decodes a valid payload", () => {
		const exit = Runtime.runSync(User_(good));
		if (exit._tag !== "success") throw new Error(`expected success, got ${exit._tag}`);
		expect(exit.value).toEqual(good);
	});

	test("does not touch the schema until Runtime.run", () => {
		const broken = Type.Unsafe({ "~kind": "Nope" });
		const pending = TypeBoxSafe.typebox(broken)(1);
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
			Pipe.catchTag("TypeBoxInvalid", (payload) => CoreSafe.ok(payload.message))(User_(bad)),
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
		expect(Runtime.runSync(TypeBoxSafe.typebox(broken)(1))._tag).toBe("die");
	});

	test("a transform decodes to its decoded type", () => {
		const schema = Type.Transform(Type.String())
			.Decode((value: string) => value.length)
			.Encode((value: number) => String(value));
		const exit = Runtime.runSync(TypeBoxSafe.typebox(schema)("abc"));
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
		expect(Runtime.runSync(TypeBoxSafe.typebox(schema)("abc"))._tag).toBe("die");
	});

	test("activates the one core Safe", () => {
		expect(TypeBoxSafe).toBe(CoreSafe);
		expect(Object.hasOwn(TypeBoxSafe, "call")).toBe(true);
		expect(Object.hasOwn(TypeBoxSafe, "typebox")).toBe(true);
		expect(Object.hasOwn(CoreSafe, "typebox")).toBe(true);
		expect(typeof TypeBoxSafe.call).toBe("function");
	});
});
