import { Safe } from "@gjuoun/safe-ts";
import { device } from "../device";
import type { HttpClient, HttpError } from "../http.client";
import type { CatalogPort } from "./port";
import { type BoardBody, boardBody, SEED_PRODUCTS } from "./seed";
import type { Catalog } from "./types";

const BOARD_ID = "board-id";
const OBJECTS = "/objects";

export interface HttpCatalogOptions {
	/** The one client this adapter is given; where it points is the composition root's call. */
	readonly http: HttpClient;
}

/** The real transport: one board document over HTTP, with the install's id remembered locally. */
export const createHttpCatalog = (options: HttpCatalogOptions): CatalogPort => {
	const http = options.http;

	const readBoard = (id: string): Safe<Catalog, HttpError> =>
		http.get<BoardBody>(`${OBJECTS}/${id}`).map((board) => ({
			id,
			version: board.data.version,
			products: board.data.products,
		}));

	/** A first launch, or a board that is gone: create it, remember its id, then read it back. */
	const createBoard = (): Safe<Catalog, HttpError> =>
		Safe.try(function* () {
			const created = yield* http.post<{ readonly id: string }>(OBJECTS, boardBody(SEED_PRODUCTS));
			device.writeScalar(BOARD_ID, created.id);
			return yield* readBoard(created.id);
		});

	return {
		load: () =>
			Safe.try(function* () {
				const stored = yield* Safe.call(() => device.readScalar(BOARD_ID));
				if (stored === null) return yield* createBoard();
				return yield* readBoard(stored).catchAll((failure) =>
					failure.kind === "http" && failure.status === 404 ? createBoard() : Safe.err(failure),
				);
			}),
		save: (catalog: Catalog) =>
			Safe.try(function* () {
				const board = yield* http.put<BoardBody>(
					`${OBJECTS}/${catalog.id}`,
					boardBody(catalog.products, catalog.version),
					{ "if-match": `"${catalog.version}"` },
				);
				return { id: catalog.id, version: board.data.version, products: board.data.products };
			}),
	};
};
