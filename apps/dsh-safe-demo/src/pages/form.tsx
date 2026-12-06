import { Safe as S, type Safe } from "@gjuoun/safe-ts";
import { signal, Text, View } from "nsh";
import { NavPage, type SelectItem } from "nsh/base";
import { checkState, outcomeOf, useSafe } from "../lib/safe";
import { nav } from "../nav";
import { describeError } from "../query/http";
import {
	CATALOG_KEY,
	type Catalog,
	type Category,
	loadCatalog,
	newProduct,
	saveCatalog,
	withProduct,
} from "../query/shop";
import { getQueryData, setQueryData, useQuery } from "../query/store";
import { useMutation } from "../query/use-mutation";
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

const draftName = signal("");
const draftPrice = signal("");
const draftCategory = signal<Category>("shrimp");
const draftStock = signal("10");

/** A new product: name and price validated on blur, the whole board written back on submit. */
export function FormPage() {
	// The board has to be loaded before a product can join it.
	const catalog = useQuery(CATALOG_KEY, loadCatalog, { staleTime: 0, persist: true });
	const ready = (): boolean => catalog.data() !== undefined;
	const nameCheck = useSafe(() => validateName(draftName()), { auto: false });
	const priceCheck = useSafe(() => validatePrice(draftPrice()), { auto: false });

	const save = useMutation(
		(product: ReturnType<typeof newProduct>) => {
			const current = getQueryData<Catalog>(CATALOG_KEY);
			if (current === undefined)
				return S.err({ kind: "storage", message: "the catalog is not loaded" } as const);
			return saveCatalog(withProduct(current, product));
		},
		{
			onSuccess: (next) => {
				setQueryData<Catalog>(CATALOG_KEY, next);
				nav.pop();
			},
		},
	);

	const publish = (): void => {
		nameCheck.run();
		priceCheck.run();
		const name = outcomeOf(validateName(draftName()));
		const price = outcomeOf(validatePrice(draftPrice()));
		if (name._tag !== "success" || price._tag !== "success") return;
		const stock = Number(draftStock().trim());
		save.mutate(
			newProduct(
				name.value,
				price.value,
				Number.isFinite(stock) && stock >= 0 ? Math.round(stock) : 0,
				draftCategory(),
			),
		);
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

				<If when={save.error() !== undefined}>
					<View class="flex-row items-center gap-2">
						<Icon name="alert" size="sm" tone="danger" />
						<Text class="text-sm text-destructive">{describeError(save.error())}</Text>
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
