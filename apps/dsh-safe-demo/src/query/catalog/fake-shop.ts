import { BOARD_NAME, CURRENCY, SEED_PRODUCTS } from "./seed";
import type { Catalog, Product } from "./types";

/** A board as the host holds it: the document plus the version a write has to match. */
export interface Board {
	readonly id: string;
	readonly name: string;
	readonly data: {
		readonly currency: string;
		readonly version: number;
		readonly products: readonly Product[];
	};
}

export type SaveResult =
	| { readonly ok: true; readonly board: Board }
	| { readonly ok: false; readonly status: 404 | 409 | 428 };

/**
 * The one in-memory shop behind every non-production path: the port's memory adapter, the mock
 * backend on localhost, and the route table the tests stub `fetch` with. A write mutates what the
 * next read returns, so "the product is on the shelf" is a real round trip, not an echo.
 */
export interface FakeShop {
	/** Registered, so two copies of this module still agree on identity. */
	readonly _tag: symbol;
	readonly create: (body: unknown) => Board;
	readonly load: (id: string) => Board | undefined;
	readonly save: (id: string, body: unknown, ifMatch: string | null) => SaveResult;
}

/** The fake shop's runtime tag; `Symbol.for` so a duplicated module instance still matches. */
export const FAKE_SHOP_TAG = Symbol.for("dsh.FakeShop");

const isProductArray = (value: unknown): value is readonly Product[] => Array.isArray(value);

const productsOf = (body: unknown, fallback: readonly Product[]): readonly Product[] => {
	if (typeof body !== "object" || body === null) return fallback;
	const data = Reflect.get(body, "data");
	if (typeof data !== "object" || data === null) return fallback;
	const products = Reflect.get(data, "products");
	return isProductArray(products) ? products : fallback;
};

export const boardToCatalog = (board: Board): Catalog => ({
	id: board.id,
	version: board.data.version,
	products: board.data.products,
});

export const createFakeShop = (seed: readonly Product[] = SEED_PRODUCTS): FakeShop => {
	const boards = new Map<string, Board>();
	let counter = 0;

	const put = (id: string, products: readonly Product[], version: number): Board => {
		const board: Board = {
			id,
			name: BOARD_NAME,
			data: { currency: CURRENCY, version, products: [...products] },
		};
		boards.set(id, board);
		return board;
	};

	return {
		_tag: FAKE_SHOP_TAG,
		create(body) {
			counter += 1;
			return put(`board-${counter}`, productsOf(body, seed), 1);
		},
		load(id) {
			return boards.get(id);
		},
		save(id, body, ifMatch) {
			const current = boards.get(id);
			if (current === undefined) return { ok: false, status: 404 };
			if (ifMatch === null || ifMatch.trim() === "") return { ok: false, status: 428 };
			const version = Number(ifMatch.replace(/"/g, ""));
			if (!Number.isFinite(version) || version !== current.data.version) {
				return { ok: false, status: 409 };
			}
			return {
				ok: true,
				board: put(id, productsOf(body, current.data.products), current.data.version + 1),
			};
		},
	};
};
