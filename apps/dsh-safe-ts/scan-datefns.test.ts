import { addDays, format } from "date-fns";
import { expect, test } from "nsh/test";

test("date-fns", () => {
	const d = new Date(2020, 0, 15);
	expect(format(d, "yyyy-MM-dd")).toBe("2020-01-15");
	expect(format(addDays(d, 2), "yyyy-MM-dd")).toBe("2020-01-17");
});
