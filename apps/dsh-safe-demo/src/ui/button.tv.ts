export const buttonLook = {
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
