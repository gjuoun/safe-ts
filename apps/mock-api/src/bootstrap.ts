import { createFakeShop, type FakeShop } from "./platform/fixture/shop.ts";
import { CatalogService } from "./routes/objects.service.ts";

export interface AppOptions {
	readonly shop?: FakeShop;
	readonly catalog?: CatalogService;
}

export interface Boot {
	readonly catalog: CatalogService;
	readonly dispose: () => Promise<void>;
}

export function bootstrap(options: AppOptions = {}): Boot {
	const shop = options.shop ?? createFakeShop();
	return {
		catalog: options.catalog ?? new CatalogService(shop),
		dispose: async () => {},
	};
}
