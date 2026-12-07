import { Safe } from "@gjuoun/safe-ts";
import { httpFailure } from "../http.client";
import { boardToCatalog, createFakeShop } from "./fake-shop";
import type { CatalogPort } from "./port";
import { SEED_PRODUCTS } from "./seed";
import type { Product } from "./types";

const BOARD_ID = "board-memory";

/** Registered, so two copies of this module still agree on identity. */
export const MEMORY_CATALOG_TAG = Symbol.for("dsh.MemoryCatalog");

/** The port plus the runtime tag it carries: the tag is the product's, not the seam's. */
export type MemoryCatalog = CatalogPort & { readonly _tag: symbol };

/** The port with no socket at all: the same fake shop, answering in the process. */
export const createMemoryCatalog = (seed: readonly Product[] = SEED_PRODUCTS): MemoryCatalog => {
	const shop = createFakeShop(seed);
	const created = shop.create({ data: { products: [...seed] } });
	let version = created.data.version;

	return {
		_tag: MEMORY_CATALOG_TAG,
		load: () => {
			const board = shop.load(BOARD_ID) ?? created;
			return Safe.ok(boardToCatalog(board));
		},
		save: (catalog) => {
			const result = shop.save(
				BOARD_ID,
				{ data: { products: [...catalog.products] } },
				String(version),
			);
			if (!result.ok) return Safe.err(httpFailure("memory://catalog", result.status));
			version = result.board.data.version;
			return Safe.ok(boardToCatalog(result.board));
		},
	};
};
