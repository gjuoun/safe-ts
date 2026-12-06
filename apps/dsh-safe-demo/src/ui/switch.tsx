import { Text, View } from "nsh";
import { Switch as Base } from "nsh/base";
import { tv } from "tailwind-variants/lite";
import { switchLook } from "./switch.tv";

const control = tv(switchLook);

/** An on/off setting: the `nsh/base` switch and its two parts, styled from the theme. */
export function Switch(props: {
	label: string;
	checked: boolean;
	onChange: (checked: boolean) => void;
}) {
	const parts = () => control();
	return (
		<View class={parts().root()}>
			<Text class={parts().label()}>{props.label}</Text>
			<Base
				checked={props.checked}
				accessibilityLabel={props.label}
				trackClass={parts().track()}
				thumbClass={parts().thumb()}
				onChange={(event) => props.onChange(event.checked)}
			/>
		</View>
	);
}
