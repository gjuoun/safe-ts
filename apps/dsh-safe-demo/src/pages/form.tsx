import { checkState, useSafe, useSafeT } from "@gjuoun/safe-nsh";
import { Safe as S, type Safe } from "@gjuoun/safe-ts";
import { signal, Text, View } from "nsh";
import { NavPage, type SelectItem } from "nsh/base";
import { describeError } from "../lib/messages";
import { nav } from "../nav";
import { catalogQuery } from "../query/catalog/query";
import { catalogRepository } from "../query/catalog/repository";
import {
	CATALOG_KEY,
	type Catalog,
	type Category,
	newProduct,
	type ShopError,
} from "../query/catalog/types";
import type { HttpError } from "../query/http.client";
import { getQueryData, setQueryData, useQuery } from "../query/store";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { AppHeader } from "../ui/header";
import { Icon } from "../ui/icon";
import { Input } from "../ui/input";
import { Select } from "../ui/select";

interface FormError {
	readonly field: "name" | "price";
	readonly message: string;
}

const MIN_NAME = 3;
const CATEGORIES: readonly SelectItem[] = [
	{ value: "shrimp", title: "Shrimp" },
	{ value: "plant", title: "Plant" },
];

const validateName = (value: string): Safe<string, FormError> =>
	value.trim().length >= MIN_NAME
		? S.ok(value.trim())
		: S.err({ field: "name", message: `at least ${MIN_NAME} characters` });

const validatePrice = (value: string): Safe<number, FormError> => {
	const parsed = Number(value.trim());
	return Number.isFinite(parsed) && parsed > 0
		? S.ok(parsed)
		: S.err({ field: "price", message: "a price above 0" });
};

/** The board a new product joins; a page never starts a write on a read that never landed. */
const requireCatalog = (): Safe<Catalog, ShopError> => {
	const current = getQueryData<Catalog>(CATALOG_KEY);
	if (current === undefined) {
		return S.err({ kind: "unloaded", message: "the catalog is not loaded" } as const);
	}
	return S.ok(current);
};

/** Validation errors paint on their fields; only a transport failure belongs on the error line. */
const transportError = (error: FormError | ShopError | undefined): HttpError | undefined =>
	error !== undefined && "kind" in error && error.kind !== "unloaded" ? error : undefined;

const draftName = signal("");
const draftPrice = signal("");
const draftCategory = signal<Category>("shrimp");
const draftStock = signal("10");

/** A new product: name and price validated on blur, the whole board written back on submit. */
export function FormPage() {
	// The board has to be loaded before a product can join it.
	const catalog = useQuery(catalogQuery());
	const ready = (): boolean => catalog.data() !== undefined;
	const nameCheck = useSafe(() => validateName(draftName()), { auto: false });
	const priceCheck = useSafe(() => validatePrice(draftPrice()), { auto: false });

	const save = useSafeT(
		() =>
			S.try(function* () {
				const name = yield* validateName(draftName());
				const price = yield* validatePrice(draftPrice());
				const current = yield* requireCatalog();
				const stock = Number(draftStock().trim());
				const product = newProduct(
					name,
					price,
					Number.isFinite(stock) && stock >= 0 ? Math.round(stock) : 0,
					draftCategory(),
				);
				return yield* catalogRepository.save(catalogRepository.withProduct(current, product));
			}),
		(mount) => {
			if (mount._tag !== "success") return;
			setQueryData<Catalog>(CATALOG_KEY, mount.value);
			nav.pop();
		},
	);

	const publish = (): void => {
		nameCheck.run();
		priceCheck.run();
		save.run();
	};

	const nameState = () => checkState(nameCheck.get());
	const priceState = () => checkState(priceCheck.get());

	return (
		<NavPage
			title="New product"
			header={<AppHeader title="New product" back onBack={() => nav.pop()} />}
		>
			<View class="flex-1 gap-4 bg-background p-4">
				<Card title="Name" description="What the catalog shows first.">
					<Input
						testID="name"
						accessibilityLabel="Name"
						placeholder="A name of at least 3 characters"
						invalid={nameState().status === "error"}
						value={draftName()}
						onChange={(event) => draftName.set(event.value)}
						onBlur={() => nameCheck.run()}
						onSubmit={() => priceCheck.run()}
					/>
					<If when={nameState().status === "error"}>
						<Text class="text-xs text-destructive">{nameState().error?.message ?? ""}</Text>
					</If>
					<If when={nameState().status === "ok"}>
						<View class="flex-row items-center gap-1">
							<Icon name="check" size="sm" tone="primary" />
							<Text class="text-xs text-theme-green">Name looks good</Text>
						</View>
					</If>
				</Card>

				<Card title="Price" description="Canadian dollars, above zero.">
					<Input
						testID="price"
						accessibilityLabel="Price"
						placeholder="9.50"
						keyboardType="decimal-pad"
						invalid={priceState().status === "error"}
						value={draftPrice()}
						onChange={(event) => draftPrice.set(event.value)}
						onBlur={() => priceCheck.run()}
					/>
					<If when={priceState().status === "error"}>
						<Text class="text-xs text-destructive">{priceState().error?.message ?? ""}</Text>
					</If>
					<If when={priceState().status === "ok"}>
						<View class="flex-row items-center gap-1">
							<Icon name="check" size="sm" tone="primary" />
							<Text class="text-xs text-theme-green">Price looks good</Text>
						</View>
					</If>
				</Card>

				<Card title="Category" description="Shrimp or plant.">
					<Select
						label="Category"
						items={CATEGORIES}
						value={draftCategory()}
						onChange={(value) => {
							if (value === "shrimp" || value === "plant") draftCategory.set(value);
						}}
					/>
				</Card>

				<If when={transportError(save.error()) !== undefined}>
					<View class="flex-row items-center gap-2">
						<Icon name="alert" size="sm" tone="danger" />
						<Text class="text-sm text-destructive">
							{describeError(transportError(save.error()))}
						</Text>
					</View>
				</If>

				<Button
					label={save.pending() ? "Publishing…" : "Add to catalog"}
					disabled={save.pending() || !ready()}
					onPress={() => publish()}
				/>
			</View>
		</NavPage>
	);
}
