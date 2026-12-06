import { Scroll, Text, View } from "nsh";
import { NavPage, type SelectItem } from "nsh/base";
import { nav } from "../nav";
import { type Appearance, useSettings } from "../store/settings";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { AppHeader } from "../ui/header";
import { Select } from "../ui/select";

const appearances: readonly SelectItem[] = [
	{ value: "system", title: "System" },
	{ value: "light", title: "Light" },
	{ value: "dark", title: "Dark" },
];

const isAppearance = (value: string | null): value is Appearance =>
	value === "system" || value === "light" || value === "dark";

export function SettingsPage() {
	const settings = useSettings();
	return (
		<NavPage title="Settings" header={<AppHeader title="Settings" back onBack={() => nav.pop()} />}>
			<Scroll class="flex-1 bg-background">
				<View class="gap-6 p-4">
					<Card title="Appearance" description="The app follows the system by default.">
						<Select
							label="Appearance"
							items={appearances}
							value={settings.appearance()}
							placeholder="System"
							onChange={(value) => {
								if (isAppearance(value)) settings.setAppearance(value);
							}}
						/>
					</Card>
					<Card title="Counter" description="Kept across launches; another window updates it live.">
						<View class="flex-row items-center gap-3">
							<Text class="text-2xl font-semibold text-foreground">{String(settings.count())}</Text>
							<Button label="Increment" size="sm" onPress={() => settings.increment()} />
							<Button label="Reset" size="sm" variant="outline" onPress={() => settings.reset()} />
						</View>
					</Card>
				</View>
			</Scroll>
		</NavPage>
	);
}
