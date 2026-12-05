import { describe, expect, test } from "bun:test";
import {
	type CommentLike,
	childrenBetween,
	closeData,
	isOpenMarkerData,
	openData,
	readMarker,
	skipToClose,
} from "../src/markers.ts";

const comment = (data: string): CommentLike & { nextSibling: CommentLike | null } => ({
	nodeType: 8,
	data,
	nextSibling: null,
});

const text = (data: string): CommentLike => ({ nodeType: 3, data, nextSibling: null });

const chain = (...nodes: CommentLike[]): void => {
	for (let i = 0; i < nodes.length - 1; i++) {
		(nodes[i] as { nextSibling: CommentLike | null }).nextSibling = nodes[i + 1] ?? null;
	}
};

describe("readMarker", () => {
	test("root and close", () => {
		expect(readMarker("[")?.kind).toBe("root");
		expect(readMarker("]")?.kind).toBe("close");
	});
	test("region kinds with and without payload", () => {
		expect(readMarker("[c")).toEqual({ kind: "region", region: "c", payload: undefined });
		expect(readMarker("[mp")).toEqual({ kind: "region", region: "m", payload: "p" });
		expect(readMarker("[b-1")).toEqual({ kind: "region", region: "b", payload: "-1" });
		expect(readMarker("[l1")).toEqual({ kind: "region", region: "l", payload: "1" });
	});
	test("non-markers", () => {
		expect(readMarker("safe-ui:mount")).toBeUndefined();
		expect(readMarker("")).toBeUndefined();
		expect(readMarker("[x")).toBeUndefined();
		expect(readMarker("hello")).toBeUndefined();
	});
});

describe("skipToClose", () => {
	test("finds the matching close, ignoring nested pairs", () => {
		const open = comment("[c");
		const nestedOpen = comment("[b0");
		const nestedClose = comment("]");
		const close = comment("]");
		const tail = comment("]");
		chain(open, text("x"), nestedOpen, text("y"), nestedClose, close, tail);
		expect(skipToClose(open)).toBe(close);
	});
	test("returns undefined when unbalanced", () => {
		const open = comment("[c");
		chain(open, text("x"));
		expect(skipToClose(open)).toBeUndefined();
	});
	test("depth counting sees root opens too", () => {
		const open = comment("[");
		const inner = comment("[c");
		const innerClose = comment("]");
		const close = comment("]");
		chain(open, inner, innerClose, close);
		expect(skipToClose(open)).toBe(close);
	});
});

describe("childrenBetween", () => {
	test("collects siblings until the close", () => {
		const open = comment("[c");
		const a = text("a");
		const b = comment("");
		const close = comment("]");
		chain(open, a, b, close);
		expect(childrenBetween(open, close)).toEqual([a, b]);
	});
});

test("isOpenMarkerData", () => {
	expect(isOpenMarkerData("[")).toBe(true);
	expect(isOpenMarkerData("[c")).toBe(true);
	expect(isOpenMarkerData("[mk")).toBe(true);
	expect(isOpenMarkerData("]")).toBe(false);
	expect(isOpenMarkerData("safe-ui:mount")).toBe(false);
	expect(isOpenMarkerData("")).toBe(false);
});

test("openData round-trip", () => {
	expect(openData("m", "p")).toBe("[mp");
	expect(readMarker(openData("m", "p"))).toEqual({ kind: "region", region: "m", payload: "p" });
	expect(readMarker(closeData())?.kind).toBe("close");
});
