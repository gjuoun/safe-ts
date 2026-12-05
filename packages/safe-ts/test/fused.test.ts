import { describe, expect, test } from "bun:test";
import { defineErrors } from "../src/errors.ts";
import { Pipe } from "../src/index.ts";
import { Outcome } from "../src/outcome.ts";
import { run, Safe } from "../src/safe.ts";

const e = defineErrors({
	not_found: (id: string) => ({ message: `no ${id}`, id }),
	boom: () => ({ message: "boom" }),
});

type Boom = ReturnType<typeof e.boom>;

const parse = (n: number): Safe<number, Boom> => (n > 0 ? Safe.ok(n) : Safe.err(e.boom()));

describe("fused methods", () => {
	test("map transforms a success and leaves failures alone", async () => {
		expect(await run(parse(2).map((n) => n * 3))).toEqual(Outcome.succeed(6));
		expect(await run(parse(0).map((n) => n * 3))).toEqual(Outcome.fail(e.boom()));
	});

	test("map turns a throw into a die", async () => {
		const defect = new Error("mapper blew up");
		const s = parse(1).map(() => {
			throw defect;
		});
		expect(await run(s)).toEqual(Outcome.die(defect));
	});

	test("flatMap drives the returned Safe in the same ctx", async () => {
		const seen: string[] = [];
		const s = parse(1).flatMap((n) =>
			Safe.try(function* () {
				yield* Safe.defer(() => {
					seen.push("released");
				});
				return n + 1;
			}),
		);
		expect(await run(s)).toEqual(Outcome.succeed(2));
		expect(seen).toEqual(["released"]);
	});

	test("flatMap unions error channels and short-circuits", async () => {
		const s = parse(0).flatMap((n) => parse(n + 1));
		expect(await run(s)).toEqual(Outcome.fail(e.boom()));
	});

	test("tap observes without changing the value, and a throw is a die", async () => {
		const seen: number[] = [];
		expect(await run(parse(3).tap((n) => seen.push(n)))).toEqual(Outcome.succeed(3));
		expect(seen).toEqual([3]);
		const defect = new Error("tap blew up");
		const bad = parse(3).tap(() => {
			throw defect;
		});
		expect(await run(bad)).toEqual(Outcome.die(defect));
	});

	test("catchAll recovers a failure and passes other arms through", async () => {
		const recovered = parse(0).catchAll(() => Safe.ok(42));
		expect(await run(recovered)).toEqual(Outcome.succeed(42));
		const defect = new Error("boom");
		const died = Safe.call((): number => {
			throw defect;
		}).catchAll(() => Safe.ok(1));
		expect(await run(died)).toEqual(Outcome.die(defect));
	});

	test("a fused chain equals its generator twin on every arm", async () => {
		const fused = parse(2)
			.map((n) => n + 1)
			.flatMap((n) => parse(n));
		const gen = Safe.try(function* () {
			const a = yield* parse(2);
			const b = yield* parse(a + 1);
			return b;
		});
		expect(await run(fused)).toEqual(await run(gen));
	});

	test("a fused node still works under Pipe.retry", async () => {
		let tries = 0;
		const flaky = Safe.call(
			() => {
				tries += 1;
				if (tries < 3) throw new Error("not yet");
				return 7;
			},
			() => e.boom(),
		);
		const s = flaky.map((n) => n * 2).pipe(Pipe.retry({ attempts: 3 }));
		expect(await run(s)).toEqual(Outcome.succeed(14));
		expect(tries).toBe(3);
	});
});

describe("fused chains stay safe to share", () => {
	test("branching from an intermediate chain does not corrupt either side", async () => {
		const base = Safe.ok(1);
		const a = base.map((n) => n + 1);
		const b = a.map((n) => n * 10);
		const c = a.map((n) => n * 100);
		expect(await run(b)).toEqual(Outcome.succeed(20));
		expect(await run(c)).toEqual(Outcome.succeed(200));
		expect(await run(a)).toEqual(Outcome.succeed(2));
	});

	test("the same fused chain can run twice", async () => {
		let calls = 0;
		const s = Safe.ok(1)
			.tap(() => {
				calls += 1;
			})
			.map((n) => n + 1);
		expect(await run(s)).toEqual(Outcome.succeed(2));
		expect(await run(s)).toEqual(Outcome.succeed(2));
		expect(calls).toBe(2);
	});

	test("an async step in the middle of a fused chain still runs the rest", async () => {
		const s = Safe.call(() => Promise.resolve(2))
			.map((n) => n * 2)
			.flatMap((n) => Safe.call(() => Promise.resolve(n + 1)))
			.tap(() => {});
		expect(await run(s)).toEqual(Outcome.succeed(5));
	});
});
