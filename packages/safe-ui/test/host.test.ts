import { expect, test } from "bun:test";
import { Runtime, Safe } from "@gjuoun/safe-ts";
import { Window } from "happy-dom";
import { component } from "../src/component.ts";
import { createDomHost, currentHost, type Host } from "../src/host.ts";
import { jsx } from "../src/jsx-runtime.ts";
import { render } from "../src/render.ts";
import { signal } from "../src/signal.ts";

interface Calls {
	createElement?: number;
	createText?: number;
	createComment?: number;
	createFragment?: number;
	setProp?: number;
	bindListener?: number;
}

const counting = (host: Host): Host & { calls: Calls } => {
	const calls: Calls = {};
	const wrap =
		<A extends unknown[], R>(key: keyof Calls, fn: (...args: A) => R) =>
		(...args: A): R => {
			calls[key] = (calls[key] ?? 0) + 1;
			return fn(...args);
		};
	return {
		markers: host.markers,
		live: host.live,
		createElement: wrap("createElement", (tag: string) => host.createElement(tag)),
		createText: wrap("createText", (data: string) => host.createText(data)),
		createComment: wrap("createComment", (data: string) => host.createComment(data)),
		createFragment: wrap("createFragment", () => host.createFragment()),
		setProp: wrap("setProp", (el: Element, key: string, value: unknown) =>
			host.setProp(el, key, value),
		),
		bindProp: (el, key, accessor) => host.bindProp(el, key, accessor),
		bindListener: wrap("bindListener", (el: Element, type: string, l: EventListener) =>
			host.bindListener(el, type, l),
		),
		applyRef: (el, v) => host.applyRef(el, v),
		applyDirective: (el, a) => host.applyDirective(el, a),
		calls,
	};
};

test("render routes every node creation through the bound host", async () => {
	const window = new Window();
	const spy = counting(createDomHost(window.document as unknown as Document));
	let hostSeen: Host | undefined;

	const Counter = component(function* () {
		hostSeen = currentHost();
		const count = signal(0);
		return jsx("div", {
			children: [
				jsx("h1", { children: [count] }),
				jsx("button", { onClick: () => count(count() + 1), children: "+1" }),
			],
		});
	});

	const app = Safe.try(function* () {
		yield* render(() => Counter(), undefined, spy);
		yield* Safe.call(() => new Promise((r) => setTimeout(r, 20)));
	});
	const outcome = await Runtime.run(app);

	expect(outcome._tag).toBe("success");
	expect(hostSeen).toBe(spy);
	expect(spy.calls.createElement).toBe(3);
	expect(spy.calls.createText).toBe(2);
	expect((spy.calls.createComment ?? 0) >= 4).toBe(true);
	expect((spy.calls.createFragment ?? 0) >= 1).toBe(true);
	window.close();
});
