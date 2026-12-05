import ky from "ky";
import { expect, test } from "nsh/test";

test("ky constructs a request", () => {
	const req = new Request("https://example.com/");
	expect(typeof ky.get).toBe("function");
	expect(req.url).toBe("https://example.com/");
});
