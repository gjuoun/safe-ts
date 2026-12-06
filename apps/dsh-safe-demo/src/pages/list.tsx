import { List, Text, View } from "nsh";
import { NavPage } from "nsh/base";
import { nav } from "../nav";
import { describeError } from "../query/http";
import { CATALOG_KEY, type Catalog, loadCatalog, priceLabel } from "../query/shop";
import { useQuery } from "../query/store";
import { AsyncView } from "../ui/async-view";
import { Badge } from "../ui/badge";
import { AppHeader, IconButton } from "../ui/header";

const rowClass =
	"gap-1 rounded-(--radius) border border-border bg-card px-4 py-3 transition-colors duration-150 motion-reduce:transition-none active:bg-accent";

/** The catalog: one cached board, a virtualized list, pull-to-refresh. */
export function ListPage() {
	const catalog = useQuery(CATALOG_KEY, loadCatalog, { staleTime: 0, persist: true });
	const products = (): Catalog["products"] => catalog.data()?.products ?? [];
	const refresh = () => catalog.refetch();

	return (
		<NavPage
			title="Shrimp Lover"
			header={
				<AppHeader
					title="Shrimp Lover"
					right={
						<View class="flex-row items-center gap-1">
							<IconButton
								name="plus"
								label="New product"
								onPress={() => nav.push({ name: "form" })}
							/>
							<IconButton
								name="settings"
								label="Settings"
								onPress={() => nav.push({ name: "settings" })}
							/>
						</View>
					}
				/>
			}
		>
			<AsyncView
				status={catalog.status()}
				errorText={describeError(catalog.error())}
				empty={catalog.data() !== undefined && products().length === 0}
				emptyText="No products on the shelf yet"
				loadingText="Loading the catalog…"
				onRetry={refresh}
			>
				<List
					each={products()}
					testID="catalog"
					class="flex-1"
					contentClass="gap-3 p-4"
					estimatedItemSize={78}
					keyExtractor={(product) => product.id}
					refreshing={catalog.isFetching()}
					onRefresh={refresh}
				>
					{(product) => (
						<View
							class={rowClass}
							role="button"
							onPress={() => nav.push({ name: "detail", id: product().id })}
						>
							<View class="flex-row items-center justify-between gap-3">
								<Text class="flex-1 text-sm font-semibold text-foreground truncate">
									{product().name}
								</Text>
								<Text class="text-sm font-semibold text-foreground">
									{priceLabel(product().price)}
								</Text>
							</View>
							<View class="flex-row items-center gap-2">
								<Badge
									label={product().category === "shrimp" ? "Shrimp" : "Plant"}
									tone={product().category === "shrimp" ? "info" : "success"}
								/>
								<Text class="text-xs text-muted-foreground">{`${product().stock} in stock`}</Text>
							</View>
						</View>
					)}
				</List>
			</AsyncView>
		</NavPage>
	);
}
