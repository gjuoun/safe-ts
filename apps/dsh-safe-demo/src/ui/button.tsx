import { split, Text } from "nsh";
import { Button as Base, type ButtonProps } from "nsh/base";
import { tv, type VariantProps } from "tailwind-variants/lite";
import { buttonLook } from "./button.tv";

const button = tv(buttonLook);

export function Button(props: ButtonProps & VariantProps<typeof button> & { label: string }) {
	const [own, rest] = split(props, ["label", "variant", "size", "class"]);
	const parts = () => button({ variant: own.variant, size: own.size, class: own.class });
	return (
		<Base {...rest} class={parts().root()}>
			<Text class={parts().label()}>{own.label}</Text>
		</Base>
	);
}
