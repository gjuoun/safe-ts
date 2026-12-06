export const headerLook = {
	slots: {
		root: "min-h-11 flex-row items-center gap-2 border-b border-border bg-background px-2 py-1",
		side: "w-20 flex-row items-center gap-1",
		title: "flex-1 text-base font-semibold text-foreground",
		action:
			"h-9 w-9 items-center justify-center rounded-(--radius) transition-colors duration-150 motion-reduce:transition-none active:bg-accent",
	},
} as const;
