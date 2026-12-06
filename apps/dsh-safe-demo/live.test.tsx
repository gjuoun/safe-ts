import { BOARD_KEY, OBJECTS } from "./test/catalog-network";
import { expect, open, test } from "nsh/test";

const target = process.env.DSH_CATALOG_BASE;
const againstMock = target !== undefined && target.startsWith("http://127.0.0.1");

/**
 * The one test that leaves the process: the real adapter, the real socket, the 127.0.0.1 grant,
 * and the bootstrap POST — all only passing when scripts/mock-server.ts is up and
 * `DSH_CATALOG_BASE` points at it (`plan/scripts/mock-live.sh` does both).
 */
test("live: the real adapter creates and reads the board on the mock backend", async () => {
	if (!againstMock) {
		console.log("live: skipped (DSH_CATALOG_BASE does not point at a mock backend)");
		return;
	}

	const app = await open("./App.tsx", { network: "live" });
	await app.waitFor("text:Blue Dream shrimp");

	const requests = app.requests();
	expect(requests.map((request) => request.method)).toEqual(["POST", "GET"]);
	expect(requests[1]?.url).toBe(`${OBJECTS}/board-1`);
	expect(app.storage()[BOARD_KEY]).toBe("board-1");
});
