import { CATALOG_BASE } from "../../config";
import { createHttpCatalog } from "./http-adapter";
import type { CatalogPort } from "./port";

/** The composition root: the one place an adapter is built, chosen, and handed to the repository. */
export const catalog: CatalogPort = createHttpCatalog({ base: CATALOG_BASE });
