import { split } from "nsh";
import { Input as Base, type InputProps } from "nsh/base";
import { tv, type VariantProps } from "tailwind-variants/lite";
import { inputLook } from "./input.tv";

const input = tv(inputLook);

export function Input(props: InputProps & VariantProps<typeof input>) {
	const [own, rest] = split(props, ["invalid", "class"]);
	return <Base {...rest} class={input({ invalid: own.invalid, class: own.class })} />;
}
