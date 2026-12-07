import type { Safe } from "@gjuoun/safe-ts";
import { catalog } from "./index";
import type { CatalogPort } from "./port";
import type { Catalog, Product, ShopError } from "./types";

/** Registered, so two copies of this module still agree on identity. */
export const CATALOG_REPOSITORY_TAG = Symbol.for("dsh.CatalogRepository");

/**
 * The pages' only entry point to the data layer: no page imports an adapter, a base URL, or
 * `fetch`. The document-shaping helpers live here so a write is always one whole board.
 */
export const createCatalogRepository = (deps: { readonly port: CatalogPort }) => ({
	_tag: CATALOG_REPOSITORY_TAG,
	load: (): Safe<Catalog, ShopError> => deps.port.load(),
	save: (next: Catalog): Safe<Catalog, ShopError> => deps.port.save(next),
	withProduct: (current: Catalog, product: Product): Catalog => ({
		...current,
		products: [...current.products.filter((item) => item.id !== product.id), product],
	}),
	withoutProduct: (current: Catalog, id: string): Catalog => ({
		...current,
		products: current.products.filter((item) => item.id !== id),
	}),
});

/** The repository a page holds: the factory's product, tag included. */
export type CatalogRepository = ReturnType<typeof createCatalogRepository>;

/** One construction at module scope, over the one port the app holds. */
export const catalogRepository = createCatalogRepository({ port: catalog });
