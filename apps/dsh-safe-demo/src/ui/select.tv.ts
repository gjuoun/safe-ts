export const selectLook = {
	slots: {
		trigger:
			"flex-row items-center justify-between gap-2 rounded-(--radius) border border-border bg-card px-3 py-2.5 transition-colors active:bg-accent",
		value: "text-base text-foreground",
		placeholder: "text-base text-muted-foreground",
		popup: "rounded-(--radius) border border-border bg-popover p-1",
		list: "gap-0.5",
		item: "rounded-(--radius) px-3 py-2 text-sm text-popover-foreground focus:bg-accent selected:bg-accent",
	},
} as const;
