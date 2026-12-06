import { Safe } from "@gjuoun/safe-ts";
import { boardToCatalog, createFakeShop } from "./fake-shop";
import type { CatalogPort } from "./port";
import { SEED_PRODUCTS } from "./seed";
import type { Product } from "./types";

const BOARD_ID = "board-memory";

/** The port with no socket at all: the same fake shop, answering in the process. */
export const createMemoryCatalog = (seed: readonly Product[] = SEED_PRODUCTS): CatalogPort => {
	const shop = createFakeShop(seed);
	const created = shop.create({ data: { products: [...seed] } });
	let version = created.data.version;

	return {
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
			if (!result.ok) {
				return Safe.err({
					kind: "http",
					url: "memory://catalog",
					status: result.status,
				} as const);
			}
			version = result.board.data.version;
			return Safe.ok(boardToCatalog(result.board));
		},
	};
};
