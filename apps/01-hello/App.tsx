import { Safe as S, type Safe } from "@gjuoun/safe-ts";
import { mount, resource, Scroll, signal, Text, View } from "nsh";
import { Button } from "./components/button";
import { Card } from "./components/card";
import { Input } from "./components/input";
import { useSafe } from "./lib/safe";

const fetches = signal(0);

const users = resource(async () => {
	fetches.update((n) => n + 1);
	await new Promise((resolve) => setTimeout(resolve, 200));
	return [{ name: "Ada Lovelace" }, { name: "Grace Hopper" }, { name: "Linus Torvalds" }];
});

function Panel(props: { title: string }) {
	return (
		<View class="flex-1 gap-2">
			<Text class="text-xs font-semibold text-muted-foreground">{props.title}</Text>
			<Each of={users() ?? []} key="index">
				{(user) => <Text class="text-sm text-foreground">{user().name}</Text>}
			</Each>
			<If when={users.state() === "pending"}>
				<Text class="text-sm text-muted-foreground">loading…</Text>
			</If>
			<If when={users.error() !== undefined}>
				<Text class="text-sm text-destructive">{String(users.error())}</Text>
			</If>
		</View>
	);
}

function Shared() {
	return (
		<Card title="Shared query" description="one module-level resource, two panels read it">
			<View class="gap-3">
				<View class="flex-row gap-4">
					<Panel title="PANEL A" />
					<Panel title="PANEL B" />
				</View>
				<View class="flex-row items-center gap-3">
					<Button label="Refetch" size="sm" onPress={() => users.refetch()} />
					<Text class="text-xs text-muted-foreground">{`fetches: ${fetches()}`}</Text>
				</View>
			</View>
		</Card>
	);
}

interface Order {
	id: number;
	name: string;
}

let orders: Order[] = [{ id: 1, name: "order 1" }];
let nextOrder = 2;

const orderList = resource(async () => {
	await new Promise((resolve) => setTimeout(resolve, 120));
	return orders.slice();
});

function Orders() {
	const saving = signal(false);

	const submit = async (name: string) => {
		saving.set(true);
		try {
			await new Promise((resolve) => setTimeout(resolve, 600));
			orders = [...orders, { id: nextOrder, name }];
			nextOrder += 1;
			orderList.refetch();
		} finally {
			saving.set(false);
		}
	};

	return (
		<Card title="Orders" description="a plain async function, then refetch()">
			<View class="gap-3">
				<Each of={orderList() ?? []} key="index">
					{(order) => <Text class="text-sm text-foreground">{order().name}</Text>}
				</Each>
				<If when={orderList.state() === "pending"}>
					<Text class="text-sm text-muted-foreground">loading…</Text>
				</If>
				<View class="flex-row items-center gap-3">
					<Button
						label="Add order"
						size="sm"
						disabled={saving()}
						onPress={() => void submit(`order ${nextOrder}`)}
					/>
					<Text class="text-xs text-muted-foreground">{saving() ? "saving…" : ""}</Text>
				</View>
			</View>
		</Card>
	);
}

interface FormError {
	field: string;
	message: string;
}

const validateName = (name: string): Safe<string, FormError> =>
	name.trim().length >= 3
		? S.ok(name.trim())
		: S.err({ field: "name", message: "at least 3 characters" });

function Form() {
	const name = signal("");
	const check = useSafe(() => validateName(name()), { auto: true });
	const result = () => {
		const outcome = check.get();
		if (outcome._tag === "success") return outcome.value;
		if (outcome._tag === "fail") return outcome.error.message;
		return null;
	};
	return (
		<Card title="Form" description="safe-ts Safe as a derived value">
			<View class="gap-3">
				<Input value={name()} placeholder="Name" onChange={(e) => name.set(e.value)} />
				<Text class="text-sm text-muted-foreground">{result() ?? ""}</Text>
			</View>
		</Card>
	);
}

function Manual() {
	const name = signal("");
	const check = useSafe(() => validateName(name()));
	const error = () => {
		const outcome = check.get();
		if (outcome._tag === "fail") return outcome.error.message;
		if (outcome._tag === "die") return "crashed";
		return null;
	};
	const ok = () => {
		const outcome = check.get();
		return outcome._tag === "success" ? `ok: ${outcome.value}` : null;
	};
	const hint = () => {
		const outcome = check.get();
		if (outcome._tag === "initial") return "not run yet";
		if (outcome._tag === "pending") return "checking…";
		return null;
	};
	return (
		<Card
			title="Manual check"
			description="useSafe without auto — it runs when the field loses focus"
		>
			<View class="gap-3">
				<Input
					value={name()}
					placeholder="Name (manual)"
					onChange={(e) => name.set(e.value)}
					onBlur={() => check.run()}
				/>
				<View class="flex-row items-center gap-3">
					<Button label="Validate" size="sm" onPress={() => check.run()} />
					<If when={hint()}>
						<Text class="text-sm text-muted-foreground">{hint()}</Text>
					</If>
					<If when={ok()}>
						<Text class="text-sm text-theme-green">{ok()}</Text>
					</If>
					<If when={error()}>
						<Text class="text-sm text-destructive">{error()}</Text>
					</If>
				</View>
			</View>
		</Card>
	);
}

function App() {
	return (
		<Scroll class="flex-1 bg-background">
			<View class="gap-6 p-6">
				<Text class="text-2xl font-semibold text-foreground">NSH resource on its own</Text>
				<Text class="text-sm text-muted-foreground">
					no query layer, no mutation layer — resource + a plain async function
				</Text>
				<Shared />
				<Orders />
				<Form />
				<Manual />
			</View>
		</Scroll>
	);
}

mount(App);
