import { Safe } from "@gjuoun/safe-ts";
import {
	HttpError,
	type ObjectNotFound,
	type PreconditionFailed,
	type PreconditionRequired,
} from "../platform/errors/http.errors.ts";
import type { Board, FakeShop } from "../platform/fixture/shop.ts";

export type SaveFailure = ObjectNotFound | PreconditionFailed | PreconditionRequired;

export class CatalogService {
	readonly #shop: FakeShop;

	constructor(shop: FakeShop) {
		this.#shop = shop;
	}

	create(body: unknown): Safe<Board, never> {
		return Safe.ok(this.#shop.create(body));
	}

	load(id: string): Safe<Board, ObjectNotFound> {
		const shop = this.#shop;
		return Safe.try(function* () {
			const board = shop.load(id);
			if (board === undefined) return yield* Safe.err(HttpError.OBJECT_NOT_FOUND({ id }));
			return board;
		});
	}

	save(id: string, body: unknown, ifMatch: string | null): Safe<Board, SaveFailure> {
		const shop = this.#shop;
		return Safe.try(function* () {
			const result = shop.save(id, body, ifMatch);
			if (result.ok) return result.board;
			if (result.status === 404) return yield* Safe.err(HttpError.OBJECT_NOT_FOUND({ id }));
			if (result.status === 409) {
				return yield* Safe.err(HttpError.PRECONDITION_FAILED({ id, ifMatch: ifMatch ?? "" }));
			}
			return yield* Safe.err(HttpError.PRECONDITION_REQUIRED({ id }));
		});
	}
}
