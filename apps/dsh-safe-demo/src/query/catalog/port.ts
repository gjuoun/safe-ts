import type { Safe } from "@gjuoun/safe-ts";
import type { Catalog, ShopError } from "./types";

/**
 * The catalog boundary: one document in, one document out. The pages' repository talks to this
 * and to nothing else, so the transport can be a socket, a memory board, or a test route table.
 */
export interface CatalogPort {
	readonly load: () => Safe<Catalog, ShopError>;
	readonly save: (catalog: Catalog) => Safe<Catalog, ShopError>;
}
