import { split } from "nsh";
import type { InputProps } from "nsh/base";
import * as BaseModule from "nsh/base";
import { tv, type VariantProps } from "tailwind-variants/lite";

const Base = BaseModule.Input;

const inputLook = {
	base: [
		"rounded-(--radius) border border-border bg-card px-3 py-2 text-base text-foreground",
		"focus:border-ring focus:ring-2 focus:ring-ring/40",
	].join(" "),
	variants: {
		invalid: { true: "border-destructive focus:border-destructive focus:ring-destructive/40" },
	},
} as const;

const input = tv(inputLook);

export function Input(props: InputProps & VariantProps<typeof input>) {
	const [own, rest] = split(props, ["invalid", "class"]);
	return <Base {...rest} class={input({ invalid: own.invalid, class: own.class })} />;
}
