export const inputLook = {
	base: [
		"rounded-(--radius) border border-border bg-card px-3 py-2 text-base text-foreground",
		"focus:border-ring focus:ring-2 focus:ring-ring/40",
	].join(" "),
	variants: {
		invalid: { true: "border-destructive focus:border-destructive focus:ring-destructive/40" },
	},
} as const;
