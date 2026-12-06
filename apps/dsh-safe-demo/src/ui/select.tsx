import { Text, View } from "nsh";
import { Select as Base, type SelectItem } from "nsh/base";
import { tv } from "tailwind-variants/lite";
import { Icon } from "./icon";
import { selectLook } from "./select.tv";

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
