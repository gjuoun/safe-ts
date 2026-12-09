import { Errors, Safe } from "@gjuoun/safe-ts";
import type { StorageModule } from "nsh";
import { expect, test } from "nsh/test";
import { createDeviceStore, type DeviceStore, type ReadOutcome } from "./device.store";
import type { Refusal } from "./refusal";

const BoardInvalidError = Errors.define({
	BoardInvalid: (issues: readonly Refusal[], message: string, raw: unknown) => ({
		issues,
		message,
		raw,
	}),
});

const BoardInvalid = BoardInvalidError.BoardInvalid;

type BoardInvalid = ReturnType<typeof BoardInvalidError.BoardInvalid>;

interface FakeOptions {
	readonly failRead?: boolean;
	readonly failWrite?: boolean;
}

const fakeStorage = (initial: Record<string, string> = {}, options: FakeOptions = {}) => {
	const data = new Map(Object.entries(initial));
	const calls: string[] = [];
	const storage: StorageModule = {
		async getItem(key) {
			calls.push(`get:${key}`);
			if (options.failRead === true) throw new Error("read refused");
			return data.get(key) ?? null;
		},
		async setItem(key, value) {
			calls.push(`set:${key}`);
			if (options.failWrite === true) throw new Error("quota exceeded");
			data.set(key, value);
		},
		async removeItem(key) {
			calls.push(`remove:${key}`);
			data.delete(key);
		},
		async keys() {
			return [...data.keys()];
		},
		async clear() {
			data.clear();
		},
		on(_event, _listener) {
			calls.push("on");
			return () => {
				calls.push("off");
			};
		},
	};
	return { storage, data, calls };
};

interface Board {
	readonly id: string;
	readonly count: number;
}

const board: Board = { id: "board-1", count: 2 };

const refusedBoard = (input: unknown): Safe<never, BoardInvalid> =>
	Safe.err(BoardInvalid([{ path: [], message: "Expected a board" }], "Expected a board", input));

const decodeBoard = (input: unknown): Safe<Board, BoardInvalid> => {
	if (typeof input !== "object" || input === null || !("id" in input) || !("count" in input))
		return refusedBoard(input);
	if (typeof input.id !== "string" || typeof input.count !== "number") return refusedBoard(input);
	return Safe.ok({ id: input.id, count: input.count });
};

const storeOver = (fake: ReturnType<typeof fakeStorage>): DeviceStore =>
	createDeviceStore({ storage: fake.storage, namespace: "dsh-safe-demo", schema: 2 });

const settle = async (): Promise<void> => {
	await Promise.resolve();
	await Promise.resolve();
};

test("an absent key is a miss, not an unusable entry", async () => {
	const fake = fakeStorage();
	const store = storeOver(fake);
	const outcome = await store.read("board", decodeBoard);
	expect(outcome.status).toBe("miss");
	expect(fake.calls).toEqual([`get:${store.entryKey("board")}`]);
});

test("a stored envelope is a hit", async () => {
	const fake = fakeStorage({
		'q:["catalog"]': JSON.stringify({ v: 2, data: board, updatedAt: 7 }),
	});
	const store = storeOver(fake);
	const outcome = await store.read('["catalog"]', decodeBoard);
	expect(outcome.status).toBe("hit");
	if (outcome.status !== "hit") return;
	expect(outcome.entry.data.id).toBe("board-1");
	expect(outcome.entry.updatedAt).toBe(7);
});

test("an unparsable envelope is unusable and is evicted once", async () => {
	const fake = fakeStorage({ 'q:["catalog"]': "not json at all" });
	const store = storeOver(fake);
	const outcome: ReadOutcome<Board> = await store.read('["catalog"]', decodeBoard);
	expect(outcome).toEqual({ status: "unusable", reason: "unreadable" });
	await settle();
	expect(fake.calls.filter((call) => call.startsWith("remove:"))).toEqual([
		`remove:${store.entryKey('["catalog"]')}`,
	]);
	expect(fake.data.size).toBe(0);
});

test("a read failure is unusable, not miss", async () => {
	const fake = fakeStorage({}, { failRead: true });
	const store = storeOver(fake);
	const outcome = await store.read("board", decodeBoard);
	expect(outcome).toEqual({ status: "unusable", reason: "unreadable" });
});

test("an envelope from a newer schema is unusable and is evicted", async () => {
	const fake = fakeStorage({
		'q:["catalog"]': JSON.stringify({ v: 9, data: board, updatedAt: 1 }),
	});
	const store = storeOver(fake);
	expect(await store.read('["catalog"]', decodeBoard)).toEqual({
		status: "unusable",
		reason: "too-new",
	});
	await settle();
	expect(fake.data.size).toBe(0);
});

test("a rejected write stays swallowed with the schema envelope intact", async () => {
	const fake = fakeStorage({}, { failWrite: true });
	const store = storeOver(fake);
	store.write("board", board, 3);
	await settle();
	expect(fake.data.size).toBe(0);
	expect(fake.calls).toEqual([`set:${store.entryKey("board")}`]);
});

test("a v1 envelope is read as v2 and rewritten with the version tag", async () => {
	const fake = fakeStorage({ 'q:["catalog"]': JSON.stringify({ data: board, updatedAt: 1 }) });
	const store = storeOver(fake);
	const outcome = await store.read('["catalog"]', decodeBoard);
	expect(outcome.status).toBe("hit");
	store.write('["catalog"]', board, 1);
	await settle();
	expect(JSON.parse(fake.data.get('q:["catalog"]') ?? "{}").v).toBe(2);
});

test("scalars keep their namespaced key and the number codec", async () => {
	const fake = fakeStorage({ "dsh-safe-demo:count": "7" });
	const store = storeOver(fake);
	expect(store.scalarKey("count")).toBe("dsh-safe-demo:count");
	expect(await store.readNumber("count")).toBe(7);
	expect(store.parseNumber("nope")).toBeUndefined();
});

test("onChange hands back the platform disposer", async () => {
	const fake = fakeStorage();
	const store = storeOver(fake);
	const stop = store.onChange(() => {});
	stop();
	expect(fake.calls).toEqual(["on", "off"]);
});
