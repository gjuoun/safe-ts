import { expect, test } from "nsh/test";
import * as v from "valibot";

test("valibot", () => {
	expect(v.parse(v.string(), "x")).toBe("x");
});
