import { Hono } from "hono";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import { type AppOptions, bootstrap } from "./bootstrap.ts";
import { HttpError } from "./platform/errors/http.errors.ts";
import { HttpFailure } from "./platform/errors/http.failure.ts";
import { createHealthRoute } from "./routes/health.route.ts";
import { createObjectsRoute } from "./routes/objects.route.ts";

export type App = Hono & { readonly dispose: () => Promise<void> };

export function createApp(options: AppOptions = {}): App {
	const { catalog, dispose } = bootstrap(options);
	const app = new Hono();

	// The web host serves the app from its own origin, so every browser call is cross-origin.
	app.use("*", cors());

	app.notFound((c) =>
		new HttpFailure(HttpError.ROUTE_NOT_FOUND({ path: c.req.path })).getResponse(),
	);

	app.onError((err) => {
		if (err instanceof HTTPException) return err.getResponse();
		console.error("[Unhandled Error]", err);
		const cause = err instanceof Error ? err.message : String(err);
		return new HttpFailure(HttpError.INTERNAL_ERROR({ cause })).getResponse();
	});

	app.route("/", createHealthRoute());
	app.route("/", createObjectsRoute(catalog));

	return Object.assign(app, { dispose });
}
