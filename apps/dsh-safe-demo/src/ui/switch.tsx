import { Text, View } from "nsh";
import * as BaseModule from "nsh/base";
import { tv } from "tailwind-variants/lite";

const Base = BaseModule.Switch;

const switchLook = {
	slots: {
		root: "flex-row items-center justify-between gap-3 py-1",
		label: "text-base text-foreground",
		track:
			"h-6 w-11 rounded-full bg-muted p-0.5 transition-colors duration-150 motion-reduce:transition-none checked:bg-primary",
		thumb:
			"h-5 w-5 rounded-full bg-background transition-transform duration-150 motion-reduce:transition-none checked:translate-x-5",
	},
} as const;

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
