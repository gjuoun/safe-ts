import { Safe } from "@gjuoun/safe-ts";
import { Storage } from "nsh";
import { fetchJson, type HttpError, HttpStatus } from "./http";
import type { QueryKey } from "./store";

/** The demo's one host, declared in nsh.json `capabilities.network.hosts`. */
const BASE = "https://api.restful-api.dev";
const OBJECTS = `${BASE}/objects`;

/** Where this install keeps the id of the catalog object it owns. */
const BOARD_STORAGE_KEY = "dsh-safe-demo:board-id";

const BOARD_NAME = "Shrimp Lover catalog";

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
	readonly products: readonly Product[];
}

export type ShopError = HttpError | { readonly kind: "storage"; readonly message: string };

interface BoardBody {
	readonly id: string;
	readonly name: string;
	readonly data: { readonly currency: string; readonly products: Product[] };
}

export const CATALOG_KEY: QueryKey = ["catalog"];

/** What a brand-new install starts with: a real shop's first shelf. */
const SEED: Product[] = [
	{ id: "p1", name: "Blue Dream shrimp", price: 6.5, stock: 24, category: "shrimp" },
	{ id: "p2", name: "Crystal Red shrimp", price: 9, stock: 12, category: "shrimp" },
	{ id: "p3", name: "Amano shrimp", price: 4, stock: 40, category: "shrimp" },
	{ id: "p4", name: "Java moss", price: 7.5, stock: 30, category: "plant" },
	{ id: "p5", name: "Bucephalandra Kedagang", price: 18, stock: 8, category: "plant" },
	{ id: "p6", name: "Salvinia auriculata", price: 5, stock: 20, category: "plant" },
];

const boardBody = (products: readonly Product[]) => ({
	name: BOARD_NAME,
	data: { currency: "CAD", products: [...products] },
});

const toShopError = (thrown: unknown): ShopError =>
	thrown instanceof HttpStatus
		? { kind: "http", url: OBJECTS, status: thrown.status }
		: {
				kind: "network",
				url: OBJECTS,
				message: thrown instanceof Error ? thrown.message : String(thrown),
			};

/** The id of this install's catalog object, created (and remembered) on first use. */
const boardId = async (signal: AbortSignal): Promise<string> => {
	const stored = await Storage.getItem(BOARD_STORAGE_KEY);
	if (stored !== null) return stored;
	const created = await fetchJson<BoardBody>(
		OBJECTS,
		{
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify(boardBody(SEED)),
		},
		signal,
	);
	await Storage.setItem(BOARD_STORAGE_KEY, created.id);
	return created.id;
};

/**
 * The whole catalog in one object: the host's list endpoint never shows objects an app created,
 * so the demo keeps one board and reads it by id — which also makes a write visible on refetch.
 */
export const loadCatalog = (): Safe<Catalog, ShopError> =>
	Safe.call(
		async (scheduler) => {
			const id = await boardId(scheduler.signal);
			const board = await fetchJson<BoardBody>(`${OBJECTS}/${id}`, undefined, scheduler.signal);
			return { id, products: board.data.products };
		},
		(thrown) => toShopError(thrown),
	);

/** Writes the whole catalog back; the host stores it, so a later read returns it. */
export const saveCatalog = (catalog: Catalog): Safe<Catalog, ShopError> =>
	Safe.call(
		async (scheduler) => {
			await fetchJson<BoardBody>(
				`${OBJECTS}/${catalog.id}`,
				{
					method: "PUT",
					headers: { "content-type": "application/json" },
					body: JSON.stringify(boardBody(catalog.products)),
				},
				scheduler.signal,
			);
			return catalog;
		},
		(thrown) => toShopError(thrown),
	);

export const priceLabel = (price: number): string => `CA$${price.toFixed(2)}`;

export const withProduct = (catalog: Catalog, product: Product): Catalog => ({
	id: catalog.id,
	products: [...catalog.products.filter((item) => item.id !== product.id), product],
});

export const withoutProduct = (catalog: Catalog, id: string): Catalog => ({
	id: catalog.id,
	products: catalog.products.filter((item) => item.id !== id),
});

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
