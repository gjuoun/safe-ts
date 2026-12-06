import type { Safe } from "@gjuoun/safe-ts";
import { catalog } from "./index";
import type { CatalogPort } from "./port";
import type { Catalog, Product, ShopError } from "./types";

/** What a page may do with the catalog: read it, write it, and change one product in it. */
export interface CatalogRepository {
	readonly load: () => Safe<Catalog, ShopError>;
	readonly save: (catalog: Catalog) => Safe<Catalog, ShopError>;
	readonly withProduct: (catalog: Catalog, product: Product) => Catalog;
	readonly withoutProduct: (catalog: Catalog, id: string) => Catalog;
}

const port: CatalogPort = catalog;

/**
 * The pages' only entry point to the data layer: no page imports an adapter, a base URL, or
 * `fetch`. The document-shaping helpers live here so a write is always one whole board.
 */
export const catalogRepository: CatalogRepository = {
	load: () => port.load(),
	save: (next) => port.save(next),
	withProduct: (current, product) => ({
		...current,
		products: [...current.products.filter((item) => item.id !== product.id), product],
	}),
	withoutProduct: (current, id) => ({
		...current,
		products: current.products.filter((item) => item.id !== id),
	}),
};
