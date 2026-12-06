import { Text, View } from "nsh";
import { tv, type VariantProps } from "tailwind-variants/lite";
import { badgeLook } from "./badge.tv";

const badge = tv(badgeLook);

export function Badge(props: VariantProps<typeof badge> & { label: string; class?: string }) {
	const parts = () => badge({ tone: props.tone, class: props.class });
	return (
		<View class={parts().root()}>
			<Text class={parts().label()}>{props.label}</Text>
		</View>
	);
}
