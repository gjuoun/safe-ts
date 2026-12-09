import { Errors, Safe } from "@gjuoun/safe-ts";
import { describeRefusal, type Refusal } from "../refusal";
import type { Catalog, Category, Product } from "./types";

const CatalogInvalidError = Errors.define({
	CatalogInvalid: (issues: readonly Refusal[], message: string, raw: unknown) => ({
		issues,
		message,
		raw,
	}),
});

export const CatalogInvalid = CatalogInvalidError.CatalogInvalid;

export type CatalogInvalid = ReturnType<typeof CatalogInvalidError.CatalogInvalid>;

type Path = readonly (string | number)[];

interface Refused {
	readonly ok: false;
	readonly issues: readonly Refusal[];
}

interface Decoded<A> {
	readonly ok: true;
	readonly value: A;
}

type Attempt<A> = Decoded<A> | Refused;

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null;

const isCategory = (value: unknown): value is Category => value === "shrimp" || value === "plant";

const refused = (path: Path, message: string): Refused => ({
	ok: false,
	issues: [{ path, message }],
});

/** A hand-written decoder mints its own tag: the refused fields, and the input it refused to trust. */
const refuse = (issues: readonly Refusal[], raw: unknown): Safe<never, CatalogInvalid> =>
	Safe.err(CatalogInvalid(issues, describeRefusal(issues), raw));

/** One product, reporting the field it stopped on under the index the catalog listed it at. */
const decodeProduct = (input: unknown, index: number): Attempt<Product> => {
	if (!isRecord(input)) return refused(["products", index], "Expected a product object");
	const { id, name, price, stock, category } = input;
	if (typeof id !== "string")
		return refused(["products", index, "id"], "Expected the product id to be a string");
	if (typeof name !== "string")
		return refused(["products", index, "name"], "Expected the product name to be a string");
	if (typeof price !== "number")
		return refused(["products", index, "price"], "Expected the product price to be a number");
	if (typeof stock !== "number")
		return refused(["products", index, "stock"], "Expected the product stock to be a number");
	if (!isCategory(category))
		return refused(
			["products", index, "category"],
			'Expected the category to be "shrimp" or "plant"',
		);
	return { ok: true, value: { id, name, price, stock, category } };
};

/** The stored board as this build can read it; a stored value it cannot read is refused, not guessed. */
export const decodeCatalog = (input: unknown): Safe<Catalog, CatalogInvalid> => {
	if (!isRecord(input))
		return refuse([{ path: [], message: "Expected the catalog to be an object" }], input);
	const { id, version } = input;
	if (typeof id !== "string")
		return refuse([{ path: ["id"], message: "Expected the catalog id to be a string" }], input);
	if (typeof version !== "number")
		return refuse(
			[{ path: ["version"], message: "Expected the catalog version to be a number" }],
			input,
		);
	if (!Array.isArray(input.products))
		return refuse([{ path: ["products"], message: "Expected the products to be a list" }], input);
	const listed: readonly unknown[] = input.products;
	const products: Product[] = [];
	for (const [index, entry] of listed.entries()) {
		const attempt = decodeProduct(entry, index);
		if (!attempt.ok) return refuse(attempt.issues, input);
		products.push(attempt.value);
	}
	return Safe.ok({ id, version, products });
};
