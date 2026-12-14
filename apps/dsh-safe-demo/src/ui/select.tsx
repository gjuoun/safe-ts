import { Text, View } from "nsh";
import type { SelectItem } from "nsh/base";
import * as BaseModule from "nsh/base";
import { tv } from "tailwind-variants/lite";
import { Icon } from "./icon";

const Base = BaseModule.Select;

const selectLook = {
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

const select = tv(selectLook);

const titleOf = (items: readonly SelectItem[], value: string | null): string | undefined =>
	items.find((item) => item.value === value)?.title;

/** One value from a short list: the `nsh/base` select underneath, styled from the theme. */
export function Select(props: {
	label: string;
	items: readonly SelectItem[];
	value: string | null;
	onChange: (value: string | null) => void;
	placeholder?: string;
	class?: string;
}) {
	const parts = () => select({ class: props.class });
	return (
		<Base
			items={[...props.items]}
			value={props.value}
			placeholder={props.placeholder}
			onChange={(event) => props.onChange(event.value)}
			itemClass={parts().item()}
			listClass={parts().list()}
			popupClass={parts().popup()}
			trigger={
				<View class={parts().trigger()} accessibilityLabel={props.label} role="button">
					<If
						when={titleOf(props.items, props.value) !== undefined}
						else={<Text class={parts().placeholder()}>{props.placeholder ?? ""}</Text>}
					>
						<Text class={parts().value()}>{titleOf(props.items, props.value) ?? ""}</Text>
					</If>
					<Icon name="chevronDown" size="sm" tone="muted" />
				</View>
			}
		/>
	);
}
