export const badgeLook = {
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
