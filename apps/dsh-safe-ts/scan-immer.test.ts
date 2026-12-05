import { produce } from "immer";
import { expect, test } from "nsh/test";

test("immer", () => {
	const next = produce({ a: 1 }, (d) => {
		d.a = 2;
	});
	expect(next.a).toBe(2);
});
