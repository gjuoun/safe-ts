import { Hono } from "hono";
import { respond } from "../platform/http/respond.ts";
import type { CatalogService } from "./objects.service.ts";

export function createObjectsRoute(catalog: CatalogService): Hono {
	const route = new Hono();

	route.post("/objects", async (c) =>
		c.json(await respond(c, catalog.create(await c.req.json())), 201),
	);

	route.get("/objects/:id", async (c) => c.json(await respond(c, catalog.load(c.req.param("id")))));

	route.put("/objects/:id", async (c) =>
		c.json(
			await respond(
				c,
				catalog.save(c.req.param("id"), await c.req.json(), c.req.header("if-match") ?? null),
			),
		),
	);

	return route;
}
