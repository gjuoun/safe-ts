import { Runtime, type Safe } from "@gjuoun/safe-ts";
import type { Context } from "hono";
import { HttpFailure } from "../errors/http.failure.ts";
import type { EnvelopeFailure } from "./envelope.ts";

export async function respond<A, E extends EnvelopeFailure>(
	c: Context,
	safe: Safe<A, E>,
): Promise<A> {
	const exit = await Runtime.run(safe, { signal: c.req.raw.signal });
	if (exit._tag === "success") return exit.value;
	if (exit._tag === "fail") throw new HttpFailure(exit.error);
	throw HttpFailure.defect(exit._tag === "die" ? exit.defect : "safe-ts: run was interrupted");
}
