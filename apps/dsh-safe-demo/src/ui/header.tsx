import { Text, View } from "nsh";
import * as BaseModule from "nsh/base";
import type { JSX } from "nsh/jsx-runtime";
import { tv } from "tailwind-variants/lite";
import { Icon, type IconName } from "./icon";

const Base = BaseModule.Button;

const headerLook = {
	slots: {
		root: "min-h-11 flex-row items-center gap-2 border-b border-border bg-background px-2 py-1",
		side: "w-20 flex-row items-center gap-1",
		title: "flex-1 text-base font-semibold text-foreground",
		action:
			"h-9 w-9 items-center justify-center rounded-(--radius) transition-colors duration-150 motion-reduce:transition-none active:bg-accent",
	},
} as const;

const header = tv(headerLook);

/** An icon-only action: the `nsh/base` button underneath, so presses, focus and the name are its. */
export function IconButton(props: { name: IconName; label: string; onPress: () => void }) {
	const parts = () => header();
	return (
		<Base accessibilityLabel={props.label} onPress={() => props.onPress()} class={parts().action()}>
			<Icon name={props.name} tone="muted" />
		</Base>
	);
}

/**
 * The header the app draws itself on the desktops and the web; iOS and Android show the system
 * header from `NavPage`'s `title`, and these actions ride along in `headerLeft` / `headerRight`.
 */
export function AppHeader(props: {
	title: string;
	back?: boolean;
	onBack?: () => void;
	right?: JSX.Element;
}) {
	const parts = () => header();
	return (
		<View class={parts().root()}>
			<View class={parts().side()}>
				<If when={props.back === true}>
					<IconButton name="back" label="Back" onPress={() => props.onBack?.()} />
				</If>
			</View>
			<Text class={parts().title()}>{props.title}</Text>
			<View class={parts().side()}>{props.right}</View>
		</View>
	);
}
