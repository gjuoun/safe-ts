import { nanoid } from "nanoid";
import { expect, test } from "nsh/test";

test("nanoid", () => {
	expect(nanoid(8).length).toBe(8);
});
