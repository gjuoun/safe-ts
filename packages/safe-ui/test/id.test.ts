import { expect, test } from "bun:test";
import { Scope } from "@gjuoun/safe-ts/internal";
import { popScope, pushScope } from "../src/defer.ts";
import { uniqueId } from "../src/id.ts";

test("uniqueId mints per render scope: same ids for same call order", async () => {
	const first: string[] = [];
	const second: string[] = [];

	const scope1 = new Scope();
	pushScope(scope1);
	first.push(uniqueId(), uniqueId());
	popScope();

	const scope2 = new Scope();
	pushScope(scope2);
	second.push(uniqueId(), uniqueId());
	popScope();

	expect(first).toEqual(["safe-1", "safe-2"]);
	expect(second).toEqual(["safe-1", "safe-2"]);
});

test("uniqueId outside a scope falls back to a detached counter", () => {
	const a = uniqueId();
	expect(a.startsWith("safe-")).toBe(true);
});
