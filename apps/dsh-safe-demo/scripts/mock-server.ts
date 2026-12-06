import { Hono } from "hono";
import { createFakeShop } from "../src/query/catalog/fake-shop";

const port = Number(process.env.PORT ?? 8788);
const shop = createFakeShop();
const app = new Hono();

app.post("/objects", async (c) => {
	const body: unknown = await c.req.json();
	return c.json(shop.create(body), 201);
});

app.get("/objects/:id", (c) => {
	const board = shop.load(c.req.param("id"));
	if (board === undefined) return c.json({ error: "not found" }, 404);
	return c.json(board);
});

app.put("/objects/:id", async (c) => {
	const body: unknown = await c.req.json();
	const result = shop.save(c.req.param("id"), body, c.req.header("if-match") ?? null);
	if (result.ok) return c.json(result.board);
	if (result.status === 428) return c.json({ error: "precondition required" }, 428);
	if (result.status === 409) return c.json({ error: "precondition failed" }, 409);
	return c.json({ error: "not found" }, 404);
});

Bun.serve({ port, hostname: "127.0.0.1", fetch: app.fetch });
console.log(`mock: listening on http://127.0.0.1:${port}`);
