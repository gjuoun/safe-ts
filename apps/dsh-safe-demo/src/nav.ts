import { createNavStack } from "nsh/base";

/**
 * The app's routes, bottom to top. A page's parameters live in its route (never in a shared
 * signal), so the same route pushed twice is two pages.
 */
export type Route =
	| { readonly name: "list" }
	| { readonly name: "detail"; readonly id: number }
	| { readonly name: "form" }
	| { readonly name: "settings" };

export const nav = createNavStack<Route>([{ name: "list" }]);
