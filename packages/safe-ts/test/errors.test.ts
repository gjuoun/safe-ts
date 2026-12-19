import { describe, expect, test } from "bun:test";
import { causeText, defineErrors, type ErrorsOf, renderError } from "../src/errors.ts";
import { Errors, Pipe } from "../src/index.ts";
import { Outcome } from "../src/outcome.ts";
import { run, Safe } from "../src/safe.ts";

const fsError = defineErrors({
	not_found: (path: string) => ({ message: `no such file: ${path}`, path }),
	denied: (path: string, cause: unknown) => ({
		message: `permission denied: ${path}`,
		path,
		cause,
	}),
});
type FsError = ErrorsOf<typeof fsError>;

describe("defineErrors", () => {
	test("wraps the factory's payload under its key", () => {
		expect(fsError.not_found("/a")).toEqual({
			not_found: { message: "no such file: /a", path: "/a" },
		});
	});

	test("adds no field of its own", () => {
		expect(Object.keys(fsError.not_found("/a"))).toEqual(["not_found"]);
	});

	test("cause is preserved", () => {
		const io = new Error("EACCES");
		expect(fsError.denied("/b", io).denied.cause).toBe(io);
	});
});

describe("renderError", () => {
	test("reads the key as the code and the payload's message", () => {
		expect(renderError(fsError.not_found("/a"))).toBe("error: not_found\n\nno such file: /a");
	});

	test("appends the cause", () => {
		expect(renderError(fsError.denied("/b", new Error("EACCES")))).toBe(
			"error: denied\n\npermission denied: /b\ncaused by: EACCES",
		);
	});

	test("a payload with no message still renders", () => {
		const bareError = defineErrors({ offline: () => ({ retries: 3 }) });
		expect(renderError(bareError.offline())).toBe("error: offline");
	});
});

describe("catchTag", () => {
	const read = (path: string): Safe<string, FsError> =>
		path === "/ok"
			? Safe.ok("data")
			: path === "/missing"
				? Safe.err(fsError.not_found(path))
				: Safe.err(fsError.denied(path, "EACCES"));

	test("handles the matching key", async () => {
		const recovered = Safe.pipe(read("/missing"), [
			Pipe.catchTag("not_found", (e: { path: string }) => Safe.ok(`default:${e.path}`)),
		]);
		expect(await run(recovered)).toEqual(Outcome.succeed("default:/missing"));
	});

	test("passes other variants through", async () => {
		const exit = await run(
			Safe.pipe(read("/secret"), [Pipe.catchTag("not_found", () => Safe.ok("x"))]),
		);
		expect(exit).toEqual(Outcome.fail(fsError.denied("/secret", "EACCES")));
	});

	test("passes a success through without calling the handler", async () => {
		let calls = 0;
		const exit = await run(
			Safe.pipe(read("/ok"), [
				Pipe.catchTag("not_found", () => {
					calls++;
					return Safe.ok("x");
				}),
			]),
		);
		expect(exit).toEqual(Outcome.succeed("data"));
		expect(calls).toBe(0);
	});
});

describe("causeText", () => {
	test("is exported on the Errors namespace", () => {
		expect(Errors.causeText).toBe(causeText);
	});

	test("Error renders its message", () => {
		expect(causeText(new Error("kaput"))).toBe("kaput");
	});

	test("object with a message renders that message", () => {
		expect(causeText({ message: "plain" })).toBe("plain");
		expect(causeText({ message: 42 })).toBe("42");
	});

	test("anything else renders via String", () => {
		expect(causeText("boom")).toBe("boom");
		expect(causeText(42)).toBe("42");
		expect(causeText(null)).toBe("null");
	});
});

describe("Outcome.render", () => {
	test("success renders empty and never calls the render fn", () => {
		let calls = 0;
		const out = Outcome.render(Outcome.succeed("v"), () => {
			calls++;
			return "x";
		});
		expect(out).toBe("");
		expect(calls).toBe(0);
	});

	test("fail uses the custom render fn", () => {
		const out = Outcome.render(
			Outcome.fail(fsError.not_found("/a")),
			(e) => "custom:" + Object.keys(e)[0],
		);
		expect(out).toBe("custom:not_found");
	});

	test("fail default renders a tagged error via Errors.render", () => {
		const out = Outcome.render(Outcome.fail(fsError.denied("/b", new Error("EACCES"))));
		expect(out).toBe("error: denied\n\npermission denied: /b\ncaused by: EACCES");
	});

	test("fail default renders a string error as itself", () => {
		expect(Outcome.render(Outcome.fail("boom"))).toBe("boom");
	});

	test("fail default renders an Error via cause text", () => {
		expect(Outcome.render(Outcome.fail(new Error("kaput")))).toBe("kaput");
	});

	test("fail default renders a plain object with message via cause text", () => {
		expect(Outcome.render(Outcome.fail({ message: "plain" }))).toBe("plain");
	});

	test("die renders the defect via cause text", () => {
		expect(Outcome.render(Outcome.die(new Error("defect-msg")))).toBe("defect-msg");
		expect(Outcome.render(Outcome.die({ message: "d" }))).toBe("d");
		expect(Outcome.render(Outcome.die(42))).toBe("42");
	});

	test("interrupt renders interrupted", () => {
		expect(Outcome.render(Outcome.interrupt())).toBe("interrupted");
	});
});
