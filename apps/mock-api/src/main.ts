import { Pipe, Runtime, Safe } from "@gjuoun/safe-ts";
import { createApp } from "./app.ts";
import { env } from "./platform/config/env.ts";

const SHUTDOWN_BUDGET_MS = 8_000;

const app = createApp();
const server = Bun.serve({ port: env.PORT, hostname: "127.0.0.1", fetch: app.fetch });

console.log(`mock-api listening on http://127.0.0.1:${server.port}`);

let draining = false;

const drain = async (): Promise<void> => {
	if (draining) process.exit(1);
	draining = true;

	const teardown = Safe.call(async () => {
		await server.stop();
		await app.dispose();
	});

	const hardExit = setTimeout(() => process.exit(1), SHUTDOWN_BUDGET_MS + 500);
	hardExit.unref();

	const exit = await Runtime.run(
		Safe.pipe(
			teardown,
			Pipe.timeout(SHUTDOWN_BUDGET_MS, () => "shutdown-timeout" as const),
		),
	);

	process.exit(exit._tag === "success" ? 0 : 1);
};

process.on("SIGINT", drain);
process.on("SIGTERM", drain);
