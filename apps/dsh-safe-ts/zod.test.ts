import { expect, test } from "nsh/test";
import { parseTodos, safeParseOk } from "./zod-probe.ts";

test("zod parses in the QuickJS guest", () => {
	expect(parseTodos([{ id: 1, title: "a", completed: false }])).toBe(1);
});

test("zod rejects a bad shape in the guest", () => {
	expect(safeParseOk({ id: "x" })).toBe(false);
	expect(safeParseOk({ id: 1, title: "ok", completed: true })).toBe(true);
});
