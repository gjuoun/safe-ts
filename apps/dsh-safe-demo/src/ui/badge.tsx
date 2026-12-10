import { Text, View } from "nsh";
import { tv, type VariantProps } from "tailwind-variants/lite";

const badgeLook = {
	slots: {
		root: "flex-row items-center rounded-full px-2.5 py-0.5",
		label: "text-xs font-medium",
	},
	variants: {
		tone: {
			neutral: { root: "bg-accent", label: "text-foreground" },
			success: { root: "bg-theme-green/15", label: "text-theme-green" },
			warning: { root: "bg-theme-yellow/15", label: "text-theme-yellow" },
			danger: { root: "bg-destructive/15", label: "text-destructive" },
			info: { root: "bg-theme-blue/15", label: "text-theme-blue" },
		},
	},
	defaultVariants: { tone: "neutral" },
} as const;

const badge = tv(badgeLook);

export function Badge(props: VariantProps<typeof badge> & { label: string; class?: string }) {
	const parts = () => badge({ tone: props.tone, class: props.class });
	return (
		<View class={parts().root()}>
			<Text class={parts().label()}>{props.label}</Text>
		</View>
	);
}
