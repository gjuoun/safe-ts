import { describe, expect, test } from "bun:test";
import { Safe } from "@gjuoun/safe-ts";
import { component } from "@gjuoun/safe-ui";
import { jsx } from "@gjuoun/safe-ui/jsx-runtime";
import { renderToStringAsync } from "../src/render.ts";

const fetchName = (ms: number) =>
	Safe.call(() => new Promise<string>((r) => setTimeout(() => r("ada"), ms)));

describe("async materialize", () => {
	const App = component(function* () {
		const name = yield* fetchName(10);
		return jsx("p", { class: "card", children: name });
	});

	test("async component settles to [mk + content under the drain", async () => {
		const { html } = await renderToStringAsync(() =>
			jsx("div", {
				children: jsx(App, { onSuspense: () => jsx("p", { children: "loading…" }) }),
			}),
		);
		expect(html).toContain("<!--[mk-->");
		expect(html).toContain('<p class="card">ada</p>');
		expect(html).not.toContain("loading…");
	});
});
