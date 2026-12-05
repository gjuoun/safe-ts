import { mount, Text, signal as ui, View } from "nsh";
import { computed, Runtime, Safe, signal, task, watch } from "../../packages/safe-ts/src/index.ts";

const count = signal(0);
const doubled = computed(() => count() * 2);
const aborted = signal(0);

const quote = task((n: number) =>
	Safe.call(async (scheduler) => {
		scheduler.onCancel(() => aborted(aborted() + 1));
		await new Promise((resolve) => setTimeout(resolve, 200));
		return `quote ${n}`;
	}),
);

const shown = ui("0");
const shownDoubled = ui("0");
const status = ui("idle");
const shownAborted = ui("0");

watch(
	() => quote(),
	(m) => {
		if (m._tag === "success") status.set(`done: ${m.value}`);
		else if (m._tag === "pending" || m._tag === "initial") status.set("loading…");
		else if (m._tag === "fail") status.set("failed");
		else status.set("idle");
	},
);

watch(
	() => aborted(),
	(n) => shownAborted.set(String(n)),
);

let seeded = false;
watch(
	() => count(),
	(n) => {
		shown.set(String(n));
		shownDoubled.set(String(doubled()));
		if (!seeded) return;
		quote.call(n);
	},
);
seeded = true;
quote.call(0);

Runtime.run(Safe.call(() => new Promise<void>((resolve) => setTimeout(resolve, 60_000))));

function App() {
	return (
		<View class="flex-1 items-center justify-center gap-4 bg-background">
			<Text class="text-3xl font-semibold text-foreground">{shown()}</Text>
			<Text class="text-lg text-muted-foreground">{shownDoubled()}</Text>
			<Text class="text-sm text-muted-foreground">{status()}</Text>
			<Text class="text-sm text-muted-foreground">{`aborted ${shownAborted()}`}</Text>
			<View
				onPress={() => count(count() + 1)}
				role="button"
				class="rounded-(--radius) bg-primary px-5 py-3"
			>
				<Text class="text-lg text-primary-foreground">Tap</Text>
			</View>
			<View
				onPress={() => count(count() - 1)}
				role="button"
				class="rounded-(--radius) bg-secondary px-5 py-3"
			>
				<Text class="text-lg">Back</Text>
			</View>
		</View>
	);
}

mount(App);
