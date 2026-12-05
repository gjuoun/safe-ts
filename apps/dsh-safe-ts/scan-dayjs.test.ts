import dayjs from "dayjs";
import { expect, test } from "nsh/test";

test("dayjs", () => {
	expect(dayjs("2020-01-15").format("YYYY-MM-DD")).toBe("2020-01-15");
	expect(dayjs("2020-01-15").add(2, "day").date()).toBe(17);
});
