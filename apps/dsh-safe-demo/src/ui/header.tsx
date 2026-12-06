import { Text, View } from "nsh";
import { Button as Base } from "nsh/base";
import type { JSX } from "nsh/jsx-runtime";
import { tv } from "tailwind-variants/lite";
import { headerLook } from "./header.tv";
import { Icon, type IconName } from "./icon";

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
