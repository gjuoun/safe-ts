import { CATALOG_BASE } from "../../config";
import { createHttpClient } from "../http.client";
import { createHttpCatalog } from "./http-adapter";
import type { CatalogPort } from "./port";

/** The composition root: the one place a transport is built, chosen, and handed to the repository. */
export const catalog: CatalogPort = createHttpCatalog({
	http: createHttpClient({ baseUrl: CATALOG_BASE }),
});
