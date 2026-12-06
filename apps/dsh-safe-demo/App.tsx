import { mount, Text } from "nsh";
import { NavPage, NavStack } from "nsh/base";
import { nav, type Route } from "./src/nav";
import { DetailPage } from "./src/pages/detail";
import { FormPage } from "./src/pages/form";
import { ListPage } from "./src/pages/list";
import { SettingsPage } from "./src/pages/settings";
import { SettingsProvider } from "./src/store/settings";

function page(route: Route) {
	switch (route.name) {
		case "list":
			return <ListPage />;
		case "detail":
			return <DetailPage id={route.id} />;
		case "form":
			return <FormPage />;
		case "settings":
			return <SettingsPage />;
		default:
			return (
				<NavPage title="Not found">
					<Text class="p-4 text-sm text-muted-foreground">No page for this route.</Text>
				</NavPage>
			);
	}
}

function App() {
	return (
		<SettingsProvider>
			<NavStack state={nav} class="flex-1 bg-background">
				{(route) => page(route)}
			</NavStack>
		</SettingsProvider>
	);
}

mount(App);
