import { Safe as S } from "@gjuoun/safe-ts";
import { signal, Text, View } from "nsh";
import { NavPage } from "nsh/base";
import { nav } from "../nav";
import { catalogQuery } from "../query/catalog/query";
import { catalogRepository } from "../query/catalog/repository";
import { type Catalog, type Product, priceLabel } from "../query/catalog/types";
import { CATALOG_KEY } from "../query/catalog/types";
import { describeError } from "../query/http";
import { getQueryData, invalidate, setQueryData, useQuery } from "../query/store";
import { useMutation } from "../query/use-mutation";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { AppHeader } from "../ui/header";
import { Icon } from "../ui/icon";
import { Input } from "../ui/input";

interface SaveVars {
	/** What the row shows after the optimistic write. */
	readonly updated: Product;
	/** What the row showed before it, and all a failed write puts back. */
	readonly previous: Product;
}

const replace = (catalog: Catalog, product: Product): Catalog => ({
	...catalog,
	products: catalog.products.map((item) => (item.id === product.id ? product : item)),
});

/** One product: edited optimistically here, written back to the board on save. */
export function DetailPage(props: { id: string }) {
	const catalog = useQuery(catalogQuery());
	const editing = signal(false);
	const draft = signal("");
	const product = (): Product | undefined =>
		catalog.data()?.products.find((item) => item.id === props.id);
	const original = (): string => product()?.name ?? "";
	const dirty = (): boolean => editing() && draft() !== original();

	const save = useMutation(
		(vars: SaveVars) => {
			const current = getQueryData<Catalog>(CATALOG_KEY);
			if (current === undefined) {
				return S.err({ kind: "storage", message: "the catalog is not loaded" } as const);
			}
			return catalogRepository.save(replace(current, vars.updated));
		},
		{
			onSuccess: () => {
				editing.set(false);
				// The cache holds the guess until the board is read again: show what the server kept.
				invalidate(CATALOG_KEY);
			},
			onError: (_error, vars) => {
				const current = getQueryData<Catalog>(CATALOG_KEY);
				if (current === undefined) return;
				const held = current.products.find((item) => item.id === vars.updated.id);
				// Only undo our own guess: a newer value in the cache is not ours to discard.
				if (held === undefined || held.name !== vars.updated.name) return;
				setQueryData<Catalog>(CATALOG_KEY, replace(current, vars.previous));
			},
		},
	);

	const submit = (): void => {
		const current = getQueryData<Catalog>(CATALOG_KEY);
		const found = product();
		if (current === undefined || found === undefined) return;
		const name = draft().trim();
		if (name.length === 0) return;
		const updated: Product = { ...found, name };
		setQueryData<Catalog>(CATALOG_KEY, replace(current, updated));
		save.mutate({ updated, previous: found });
	};

	return (
		<NavPage
			title={original()}
			popOnBack={!dirty()}
			header={
				<AppHeader
					title={original()}
					back
					onBack={() => nav.pop()}
					right={
						<Button
							label={editing() ? "Cancel" : "Edit name"}
							size="sm"
							variant="link"
							onPress={() => {
								if (editing()) editing.set(false);
								else {
									draft.set(original());
									editing.set(true);
								}
							}}
						/>
					}
				/>
			}
		>
			<View class="flex-1 bg-background">
				<If when={catalog.status() === "loading" || catalog.status() === "idle"}>
					<View class="flex-1 items-center justify-center p-6">
						<Text class="text-sm text-muted-foreground">Loading the product…</Text>
					</View>
				</If>
				<If when={catalog.status() === "error"}>
					<View class="flex-1 items-center justify-center gap-3 p-6">
						<Icon name="alert" size="lg" tone="danger" />
						<Text class="text-sm text-destructive text-center">
							{describeError(catalog.error())}
						</Text>
						<Button label="Retry" size="sm" variant="outline" onPress={() => catalog.refetch()} />
					</View>
				</If>
				<If when={catalog.status() === "success"}>
					<View class="gap-4 p-4">
						<If when={editing()}>
							<Input
								testID="product-name"
								accessibilityLabel="Product name"
								value={draft()}
								onChange={(event) => draft.set(event.value)}
								onSubmit={() => submit()}
							/>
						</If>
						<If when={!editing()}>
							<Text class="text-2xl font-semibold text-foreground">{original()}</Text>
						</If>
						<View class="flex-row items-center gap-3">
							<Text class="text-base text-foreground">{priceLabel(product()?.price ?? 0)}</Text>
							<Badge
								label={product()?.category === "shrimp" ? "Shrimp" : "Plant"}
								tone={product()?.category === "shrimp" ? "info" : "success"}
							/>
							<Text class="text-sm text-muted-foreground">
								{`${product()?.stock ?? 0} in stock`}
							</Text>
						</View>
						<If when={editing()}>
							<View class="flex-row items-center gap-3">
								<Button
									label={save.pending() ? "Saving…" : "Save"}
									size="sm"
									disabled={save.pending() || draft().trim().length === 0}
									onPress={() => submit()}
								/>
								<Button
									label="Revert"
									size="sm"
									variant="outline"
									onPress={() => draft.set(original())}
								/>
							</View>
						</If>
						<If when={save.error() !== undefined}>
							<View class="flex-row items-center gap-2">
								<Icon name="alert" size="sm" tone="danger" />
								<Text class="text-sm text-destructive">{describeError(save.error())}</Text>
							</View>
						</If>
					</View>
				</If>
			</View>
		</NavPage>
	);
}
