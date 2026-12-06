import { Safe } from "@gjuoun/safe-ts";
import { fetchJson, toHttpError } from "../http";
import { readText, writeText } from "../persist";
import type { CatalogPort } from "./port";
import { type BoardBody, SEED_PRODUCTS, boardBody } from "./seed";
import type { Catalog, ShopError } from "./types";

const BOARD_ID = "board-id";

export interface HttpCatalogOptions {
	/** Where the catalog lives: the public demo host, or the mock backend on localhost. */
	readonly base: string;
}

/** The real transport: one board document over HTTP, with the install's id remembered locally. */
export const createHttpCatalog = (options: HttpCatalogOptions): CatalogPort => {
	const objects = `${options.base}/objects`;

	const boardId = async (signal: AbortSignal): Promise<string> => {
		const stored = await readText(BOARD_ID);
		if (stored !== null) return stored;
		const created = await fetchJson<{ readonly id: string }>(
			objects,
			{
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify(boardBody(SEED_PRODUCTS)),
			},
			signal,
		);
		writeText(BOARD_ID, created.id);
		return created.id;
	};

	return {
		load: () =>
			Safe.call(
				async (scheduler) => {
					const id = await boardId(scheduler.signal);
					const board = await fetchJson<BoardBody>(
						`${objects}/${id}`,
						undefined,
						scheduler.signal,
					);
					return { id, version: board.data.version, products: board.data.products };
				},
				(thrown) => toHttpError(objects, thrown),
			),
		save: (catalog: Catalog) =>
			Safe.call(
				async (scheduler) => {
					const board = await fetchJson<BoardBody>(
						`${objects}/${catalog.id}`,
						{
							method: "PUT",
							headers: {
								"content-type": "application/json",
								// The version this copy was read at: the host answers 409 if it moved on.
								"if-match": `"${catalog.version}"`,
							},
							body: JSON.stringify(boardBody(catalog.products, catalog.version)),
						},
						scheduler.signal,
					);
					return { id: catalog.id, version: board.data.version, products: board.data.products };
				},
				(thrown) => toHttpError(objects, thrown),
			),
	};
};
