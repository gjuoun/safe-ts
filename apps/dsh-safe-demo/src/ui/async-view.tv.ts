export const asyncViewLook = {
	slots: {
		root: "flex-1",
		state:
			"flex-1 items-center justify-center gap-3 p-6 transition-opacity duration-200 motion-reduce:transition-none",
		bar: "w-32",
		track: "h-1 rounded-full bg-muted",
		indicator: "h-1 rounded-full bg-primary animate-pulse",
		label: "text-sm text-muted-foreground",
		error: "text-sm text-destructive text-center",
	},
} as const;
