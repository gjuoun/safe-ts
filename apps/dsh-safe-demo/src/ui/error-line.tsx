import { Text, View } from "nsh";
import { Icon } from "./icon";

/** The one inline error line: an alert icon and the error's own message, or nothing at all. */
export function ErrorLine(props: { error: { readonly message: string } | undefined }) {
	const text = () => props.error?.message ?? "";
	return (
		<If when={text() !== ""}>
			<View class="flex-row items-center gap-2">
				<Icon name="alert" size="sm" tone="danger" />
				<Text class="text-sm text-destructive">{text()}</Text>
			</View>
		</If>
	);
}
