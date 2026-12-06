import { Text, View } from "nsh";
import type { JSX } from "nsh/jsx-runtime";
import { tv } from "tailwind-variants/lite";
import { cardLook } from "./card.tv";

const card = tv(cardLook);

export function Card(props: {
	title?: string;
	description?: string;
	children?: JSX.Element;
	class?: string;
}) {
	const parts = () => card({ class: props.class });
	return (
		<View class={parts().root()}>
			<If when={!!props.title}>
				<Text class={parts().title()}>{props.title}</Text>
			</If>
			<If when={!!props.description}>
				<Text class={parts().description()}>{props.description}</Text>
			</If>
			{props.children}
		</View>
	);
}
