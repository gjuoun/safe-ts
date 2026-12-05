import { expect, test } from "nsh/test";
import superjson from "superjson";

test("superjson", () => {
	expect(superjson.stringify({ a: 1 })).toContain("1");
});
