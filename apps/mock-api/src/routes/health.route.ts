import { Hono } from "hono";

export function createHealthRoute(): Hono {
	const route = new Hono();
	route.get("/health", (c) => c.json({ ok: true }));
	return route;
}
