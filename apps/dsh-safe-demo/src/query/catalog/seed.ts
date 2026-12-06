import type { Product } from "./types";

export const BOARD_NAME = "Shrimp Lover catalog";
export const CURRENCY = "CAD";

/** What a brand-new install starts with: a real shop's first shelf. */
export const SEED_PRODUCTS: readonly Product[] = [
	{ id: "p1", name: "Blue Dream shrimp", price: 6.5, stock: 24, category: "shrimp" },
	{ id: "p2", name: "Crystal Red shrimp", price: 9, stock: 12, category: "shrimp" },
	{ id: "p3", name: "Amano shrimp", price: 4, stock: 40, category: "shrimp" },
	{ id: "p4", name: "Java moss", price: 7.5, stock: 30, category: "plant" },
	{ id: "p5", name: "Bucephalandra Kedagang", price: 18, stock: 8, category: "plant" },
	{ id: "p6", name: "Salvinia auriculata", price: 5, stock: 20, category: "plant" },
];

/** The board document the host stores: a name, a currency, a version, and every product. */
export interface BoardBody {
	readonly id?: string;
	readonly name: string;
	readonly data: {
		readonly currency: string;
		readonly version: number;
		readonly products: readonly Product[];
	};
}

export const boardBody = (products: readonly Product[], version = 1): BoardBody => ({
	name: BOARD_NAME,
	data: { currency: CURRENCY, version, products: [...products] },
});
