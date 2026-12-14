import { useSafe } from "@gjuoun/safe-nsh";
import { Safe } from "@gjuoun/safe-ts";
import { mount, signal, Text, View } from "nsh";
import { Button } from "../src/ui/button";

const draft = signal("a");

/**
 * The smallest app that exercises the merged `useSafe`: one manual runner with `onSettle`,
 * one failing runner for `error()`, one `auto` runner re-firing on its tracked input, and
 * one runner that records `pending()` in the same press that calls `run()` — the contract
 * says the settle lands a microtask later, so that read must still be pending.
 */
function Probe() {
	const settled = signal("idle");
	const once = useSafe({
		fn: () => Safe.ok("hit"),
		onSettle: (mount) => settled.set(`settled:${mount._tag}`),
	});

	const failing = useSafe({
		fn: () => Safe.err({ message: "no good" }),
	});

	const autoCount = signal(0);
	useSafe({
		fn: () => Safe.ok(draft()),
		auto: true,
		onSettle: () => autoCount.set(autoCount() + 1),
	});

	const afterRun = signal("not-run");
	const slow = useSafe({
		fn: () => Safe.ok("slow-ok"),
	});

	return (
		<View class="flex-1 gap-2 bg-background p-4">
			<Text>{settled()}</Text>
			<Text>{`auto=${autoCount()}`}</Text>
			<Text>{failing.error()?.message ?? "clean"}</Text>
			<Text>{afterRun()}</Text>
			<Button label="run-once" onPress={() => once.run()} />
			<Button label="run-fail" onPress={() => failing.run()} />
			<Button
				label="run-slow"
				onPress={() => {
					slow.run();
					afterRun.set(slow.pending() ? "pending-after-run" : "settled-after-run");
				}}
			/>
			<Button label="bump" onPress={() => draft.set(`${draft()}x`)} />
		</View>
	);
}

mount(Probe);
