import { split, Text } from "nsh";
import type { ButtonProps } from "nsh/base";
import * as BaseModule from "nsh/base";
import { tv, type VariantProps } from "tailwind-variants/lite";

const Base = BaseModule.Button;

const buttonLook = {
	slots: {
		root: "flex-row items-center justify-center rounded-(--radius) disabled:opacity-50",
		label: "font-semibold",
	},
	variants: {
		variant: {
			solid: { root: "bg-primary active:bg-primary/90", label: "text-primary-foreground" },
			outline: {
				root: "border border-border bg-transparent active:bg-accent",
				label: "text-foreground",
			},
			ghost: { root: "bg-transparent active:bg-accent", label: "text-muted-foreground" },
			link: { root: "bg-transparent active:opacity-60", label: "text-primary" },
			danger: { root: "bg-destructive active:bg-destructive/90", label: "text-background" },
		},
		size: {
			sm: { root: "px-3 py-1.5", label: "text-sm" },
			md: { root: "px-4 py-2.5", label: "text-base" },
			lg: { root: "px-6 py-3", label: "text-lg" },
		},
	},
	defaultVariants: { variant: "solid", size: "md" },
} as const;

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
