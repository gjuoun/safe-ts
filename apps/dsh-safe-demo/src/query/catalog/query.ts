import type { QuerySpec } from "../store";
import { catalogRepository } from "./repository";
import { CATALOG_KEY, type Catalog, type ShopError } from "./types";

/**
 * The catalog's cache entry, in one place: same key, same loader, same options for every screen.
 * Pages call `useQuery(catalogQuery())` and never name a key or an option themselves.
 */
export const catalogQuery = (): QuerySpec<Catalog, ShopError> => ({
	key: CATALOG_KEY,
	run: catalogRepository.load,
	staleTime: 0,
	persist: true,
});
