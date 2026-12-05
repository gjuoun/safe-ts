import { expect, test } from "bun:test";
import { signal } from "@gjuoun/safe-ts";
import { Window } from "happy-dom";
import { component } from "../src/component.ts";
import { jsx } from "../src/jsx-runtime.ts";
import { mount } from "../src/mount.ts";

const Widget = component(function* () {
	return jsx("span", { children: "w" });
});

test("arm.scope.close on region teardown settles", async () => {
	const window = new Window();
	globalThis.document = window.document as unknown as Document;
	const host = document.createElement("div");
	const on = signal(true);
	const app = mount(
		() =>
			jsx("div", {
				children: () => (on() ? jsx(Widget, {}) : jsx("p", { children: "x" })),
			}),
		host,
	);
	await new Promise((r) => setTimeout(r, 20));
	on(false);
	await new Promise((r) => setTimeout(r, 20));
	expect(host.innerHTML).toContain("x");
	await app.dispose();
	window.close();
});
