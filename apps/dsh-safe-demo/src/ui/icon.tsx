import { Image, token } from "nsh";
import { tv } from "tailwind-variants/lite";
import { type IconSize, type IconTone, iconLook, iconTone } from "./icon.tv";
import alert from "./icons/alert.svg";
import back from "./icons/back.svg";
import check from "./icons/check.svg";
import chevronDown from "./icons/chevron-down.svg";
import edit from "./icons/edit.svg";
import plus from "./icons/plus.svg";
import refresh from "./icons/refresh.svg";
import settings from "./icons/settings.svg";

const icon = tv(iconLook);

const glyphs = { alert, back, check, chevronDown, edit, plus, refresh, settings } as const;

export type IconName = keyof typeof glyphs;

/** The app's only SVG entry point: one family, tinted from the theme, sized in points. */
export function Icon(props: { name: IconName; size?: IconSize; tone?: IconTone; class?: string }) {
	const parts = () => icon({ size: props.size, class: props.class });
	return (
		<Image
			src={glyphs[props.name]}
			class={parts()}
			style={{ tintColor: token(iconTone[props.tone ?? "foreground"]) }}
		/>
	);
}
