export const iconLook = {
	base: "shrink-0",
	variants: {
		size: {
			sm: "h-4 w-4",
			md: "h-5 w-5",
			lg: "h-6 w-6",
		},
	},
	defaultVariants: { size: "md" },
} as const;

/** The theme role each tone paints with (tint comes from `token()`, never from a raw color). */
export const iconTone = {
	foreground: "foreground",
	muted: "muted-foreground",
	primary: "primary",
	danger: "destructive",
} as const;

export type IconSize = keyof typeof iconLook.variants.size;
export type IconTone = keyof typeof iconTone;
