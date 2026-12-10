import { Text, View } from "nsh";
import { Progress } from "nsh/base";
import type { JSX } from "nsh/jsx-runtime";
import { tv } from "tailwind-variants/lite";
import type { QueryStatus } from "../query/store";
import { Button } from "./button";
import { Icon } from "./icon";

const asyncViewLook = {
	slots: {
		root: "flex-1",
		state:
			"flex-1 items-center justify-center gap-3 p-6 transition-opacity duration-200 motion-reduce:transition-none",
		bar: "w-32",
		track: "h-1 rounded-full bg-muted",
		indicator: "h-1 rounded-full bg-primary animate-pulse",
		label: "text-sm text-muted-foreground",
		error: "text-sm text-destructive text-center",
	},
} as const;

const view = tv(asyncViewLook);

/**
 * The app's one async convention: loading, error with a retry, empty, or the content. Every
 * screen reads a query through it, so a slow or failed load looks the same everywhere.
 */
export function AsyncView(props: {
	status: QueryStatus;
	errorText: string;
	empty?: boolean;
	emptyText?: string;
	loadingText?: string;
	onRetry: () => void;
	children?: JSX.Element;
}) {
	const parts = () => view();
	return (
		<View class={parts().root()}>
			<If when={props.status === "loading" || props.status === "idle"}>
				<View class={parts().state()}>
					<Progress
						indeterminate
						class={parts().bar()}
						trackClass={parts().track()}
						indicatorClass={parts().indicator()}
					/>
					<Text class={parts().label()}>{props.loadingText ?? "Loading…"}</Text>
				</View>
			</If>
			<If when={props.status === "error"}>
				<View class={parts().state()}>
					<Icon name="alert" size="lg" tone="danger" />
					<Text class={parts().error()}>{props.errorText}</Text>
					<Button label="Retry" size="sm" variant="outline" onPress={() => props.onRetry()} />
				</View>
			</If>
			<If when={props.status === "success" && props.empty === true}>
				<View class={parts().state()}>
					<Text class={parts().label()}>{props.emptyText ?? "Nothing here yet."}</Text>
				</View>
			</If>
			<If when={props.status === "success" && props.empty !== true}>{props.children}</If>
		</View>
	);
}
