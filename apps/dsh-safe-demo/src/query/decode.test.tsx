import { Errors, Runtime } from "@gjuoun/safe-ts";
import { expect, test } from "nsh/test";
import { decodeCatalog } from "./catalog/decode";
import { decodeEnvelope } from "./envelope";

const product = (id: string) => ({
	id,
	name: `item ${id}`,
	price: 10,
	stock: 3,
	category: "shrimp",
});

test("decode: a v2 envelope keeps its data, version and timestamp", () => {
	const exit = Runtime.runSync(decodeEnvelope({ v: 2, data: { id: "board-1" }, updatedAt: 7 }));
	if (exit._tag !== "success") throw new Error(`expected success, got ${exit._tag}`);
	expect(exit.value).toEqual({ v: 2, data: { id: "board-1" }, updatedAt: 7 });
});

test("decode: a v1 envelope reads as version 1 with no timestamp", () => {
	const exit = Runtime.runSync(decodeEnvelope({ data: { id: "board-1" } }));
	if (exit._tag !== "success") throw new Error(`expected success, got ${exit._tag}`);
	expect(exit.value.v).toBe(1);
	expect(exit.value.updatedAt).toBe(0);
});

test("decode: an envelope that is not an object is refused with no path", () => {
	const exit = Runtime.runSync(decodeEnvelope("not json at all"));
	if (exit._tag !== "fail") throw new Error(`expected fail, got ${exit._tag}`);
	expect(exit.error.EnvelopeInvalid.issues.map((issue) => issue.path)).toEqual([[]]);
	expect(exit.error.EnvelopeInvalid.message.length).toBeGreaterThan(0);
	expect(Errors.render(exit.error)).toBe(
		"error: EnvelopeInvalid\n\n<input>: Expected the stored envelope to be an object",
	);
});

test("decode: a non-numeric updatedAt names that field", () => {
	const exit = Runtime.runSync(decodeEnvelope({ v: 2, data: {}, updatedAt: "soon" }));
	if (exit._tag !== "fail") throw new Error(`expected fail, got ${exit._tag}`);
	expect(exit.error.EnvelopeInvalid.issues.map((issue) => issue.path)).toEqual([["updatedAt"]]);
	expect(exit.error.EnvelopeInvalid.message).toContain("updatedAt");
});

test("decode: a catalog whose third product has no price names products.2.price", () => {
	const stored = {
		id: "board-1",
		version: 1,
		products: [
			product("p-1"),
			product("p-2"),
			{ id: "p-3", name: "Java moss", stock: 3, category: "plant" },
		],
	};
	const exit = Runtime.runSync(decodeCatalog(stored));
	if (exit._tag !== "fail") throw new Error(`expected fail, got ${exit._tag}`);
	expect(exit.error.CatalogInvalid.issues.map((issue) => issue.path)).toEqual([
		["products", 2, "price"],
	]);
	expect(exit.error.CatalogInvalid.message).toBe(
		"products.2.price: Expected the product price to be a number",
	);
	expect(Errors.render(exit.error)).toBe(
		"error: CatalogInvalid\n\nproducts.2.price: Expected the product price to be a number",
	);
});
