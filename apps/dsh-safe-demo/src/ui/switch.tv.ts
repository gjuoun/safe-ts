export const switchLook = {
	slots: {
		root: "flex-row items-center justify-between gap-3 py-1",
		label: "text-base text-foreground",
		track:
			"h-6 w-11 rounded-full bg-muted p-0.5 transition-colors duration-150 motion-reduce:transition-none checked:bg-primary",
		thumb:
			"h-5 w-5 rounded-full bg-background transition-transform duration-150 motion-reduce:transition-none checked:translate-x-5",
	},
} as const;
