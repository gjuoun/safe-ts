import type { Safe } from "@gjuoun/safe-ts";
import type { HttpError } from "../http";
import type { QueryKey } from "../store";

export type Category = "shrimp" | "plant";

export interface Product {
	readonly id: string;
	readonly name: string;
	readonly price: number;
	readonly stock: number;
	readonly category: Category;
}

export interface Catalog {
	readonly id: string;
	/** The version this copy was read at: a write has to name it, or the server refuses. */
	readonly version: number;
	readonly products: readonly Product[];
}

export type ShopError = HttpError | { readonly kind: "storage"; readonly message: string };

/** The one key the whole catalog lives under, whichever adapter answers. */
export const CATALOG_KEY: QueryKey = ["catalog"];

export const priceLabel = (price: number): string => `CA$${price.toFixed(2)}`;

export const newProduct = (
	name: string,
	price: number,
	stock: number,
	category: Category,
): Product => ({
	id: `p-${Date.now().toString(36)}`,
	name,
	price,
	stock,
	category,
});
