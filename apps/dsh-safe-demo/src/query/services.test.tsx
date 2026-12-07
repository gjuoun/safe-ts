import type { StorageModule } from "nsh";
import { expect, test } from "nsh/test";
import { createSettingsStore } from "../store/settings";
import { createFakeShop } from "./catalog/fake-shop";
import { createHttpCatalog } from "./catalog/http-adapter";
import { createMemoryCatalog } from "./catalog/memory-adapter";
import { createCatalogRepository } from "./catalog/repository";
import { createDeviceStore } from "./device.store";
import { createHttpClient } from "./http.client";
import { createQueryStore } from "./store";

interface Tagged {
	readonly name: string;
	readonly tag: symbol;
}

/** The smallest `Storage` a store can be built over: nothing stored, nothing subscribed. */
const emptyStorage: StorageModule = {
	getItem: async () => null,
	setItem: async () => {},
	removeItem: async () => {},
	keys: async () => [],
	clear: async () => {},
	on: () => () => {},
};

/**
 * The audit's enforcement: a product that forgets its tag, or names it outside the `dsh` namespace,
 * fails here. `Symbol.keyFor` reads the registered key, so this also proves `Symbol.for` was used.
 */
test("every service product carries its own dsh-namespaced tag", () => {
	const http = createHttpClient({ baseUrl: "http://127.0.0.1:8788" });
	const tagged: readonly Tagged[] = [
		{ name: "dsh.HttpClient", tag: http._tag },
		{
			name: "dsh.DeviceStore",
			tag: createDeviceStore({
				storage: emptyStorage,
				namespace: "dsh-safe-demo",
				schema: 2,
			})._tag,
		},
		{ name: "dsh.HttpCatalog", tag: createHttpCatalog({ http })._tag },
		{ name: "dsh.MemoryCatalog", tag: createMemoryCatalog()._tag },
		{ name: "dsh.FakeShop", tag: createFakeShop()._tag },
		{
			name: "dsh.CatalogRepository",
			tag: createCatalogRepository({ port: createMemoryCatalog() })._tag,
		},
		{
			name: "dsh.QueryStore",
			tag: createQueryStore({
				device: createDeviceStore({
					storage: emptyStorage,
					namespace: "dsh-safe-demo",
					schema: 2,
				}),
			})._tag,
		},
		{
			name: "dsh.SettingsStore",
			tag: createSettingsStore({
				device: createDeviceStore({
					storage: emptyStorage,
					namespace: "dsh-safe-demo",
					schema: 2,
				}),
			})._tag,
		},
	];

	for (const product of tagged) {
		expect(`${product.name}:${String(Symbol.keyFor(product.tag))}`).toBe(
			`${product.name}:${product.name}`,
		);
	}
});
