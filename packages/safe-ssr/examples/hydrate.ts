import { hydrate } from "@gjuoun/safe-ssr/hydrate";
import { signal } from "@gjuoun/safe-ui";
import { jsx } from "@gjuoun/safe-ui/jsx-runtime";

const count = signal(0);
const App = () =>
	jsx("main", {
		"data-app": true,
		children: [
			jsx("h1", { children: "safe-ts ui — SSR" }),
			jsx("p", { "data-count": true, children: [count] }),
			jsx("button", { "data-btn": true, onClick: () => count(count() + 1), children: "+1" }),
		],
	});

hydrate(() => App(), document.body);
