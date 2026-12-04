import { afterEach, beforeEach, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { type Outcome, Runtime, Safe } from "../src/index.ts";
import { signal } from "../src/signal.ts";
import { component, defer, insert, materialize, render, setProp, toNode } from "../src/ui/index.ts";
import { jsx } from "../src/ui/jsx-runtime.ts";

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

const settle = async (): Promise<void> => {
	await tick();
	await tick();
	await tick();
};

let window: Window;

beforeEach(() => {
	window = new Window();
	globalThis.document = window.document as unknown as Document;
});

afterEach(() => {
	delete (globalThis as { document?: Document }).document;
});

const mountTree = (
	build: () => Node,
	options?: { onDefect?: (defect: unknown) => void },
): { node: Node; unmount: () => Promise<Outcome<unknown, unknown>> } => {
	const controller = new AbortController();
	let node: Node | undefined;
	const exit = Runtime.run(
		Safe.try(function* () {
			node = yield* render(build, options);
			yield* Safe.call(() => new Promise<never>(() => {}));
		}),
		{ signal: controller.signal },
	);
	return {
		node: node as Node,
		unmount: async () => {
			controller.abort();
			return await exit;
		},
	};
};

test("insert binds dynamic text and updates in place", async () => {
	const count = signal(0);
	const { node, unmount } = mountTree(() => {
		const box = document.createElement("div");
		insert(box, () => `count:${count()}`);
		return box;
	});
	expect(node.textContent).toBe("count:0");
	count(5);
	expect(node.textContent).toBe("count:5");
	count(6);
	expect(node.textContent).toBe("count:6");
	await unmount();
	count(7);
	expect(node.textContent).toBe("count:6");
});

test("insert places static values and honors the marker", async () => {
	const { node, unmount } = mountTree(() => {
		const box = document.createElement("ul");
		const tail = document.createElement("li");
		tail.textContent = "tail";
		box.appendChild(tail);
		insert(box, "head", tail);
		return box;
	});
	expect(node.firstChild?.textContent).toBe("head");
	expect(node.lastChild?.textContent).toBe("tail");
	await unmount();
});

test("insert replaces node values and flattens arrays", async () => {
	const items = signal<readonly string[]>(["a", "b"]);
	const { node, unmount } = mountTree(() => {
		const box = document.createElement("div");
		insert(box, () => items());
		return box;
	});
	expect(node.textContent).toBe("ab");
	items(["c"]);
	expect(node.textContent).toBe("c");
	await unmount();
});

test("setProp binds class, attributes, and events", async () => {
	const theme = signal("dark");
	const clicks: string[] = [];
	const { node, unmount } = mountTree(() => {
		const el = document.createElement("section");
		setProp(el, "class", () => theme());
		setProp(el, "data-theme", () => theme());
		setProp(el, "onClick", () => {
			clicks.push(theme());
		});
		return el;
	});
	const section = node as Element;
	expect(section.getAttribute("class")).toBe("dark");
	expect(section.getAttribute("data-theme")).toBe("dark");
	theme("light");
	expect(section.getAttribute("class")).toBe("light");
	expect(section.getAttribute("data-theme")).toBe("light");
	(node as HTMLElement).click();
	expect(clicks).toEqual(["light"]);
	await unmount();
	(node as HTMLElement).click();
	expect(clicks.length).toBe(1);
});

test("component instances get isolated state and scopes", async () => {
	const Counter = component(function* () {
		const count = signal(0);
		const root = document.createElement("div");
		const label = document.createElement("span");
		insert(label, () => String(count()));
		const button = document.createElement("button");
		setProp(button, "onClick", () => count(count() + 1));
		root.append(label, button);
		return root;
	});
	const { node, unmount } = mountTree(() => {
		const box = document.createElement("main");
		box.append(materialize(Counter()), materialize(Counter()));
		return box;
	});
	await settle();
	const main = node as Element;
	const labels = main.querySelectorAll("span");
	const buttons = main.querySelectorAll("button");
	expect(labels.length).toBe(2);
	(buttons[0] as HTMLElement).click();
	expect(labels[0]?.textContent).toBe("1");
	expect(labels[1]?.textContent).toBe("0");
	(buttons[1] as HTMLElement).click();
	expect(labels[0]?.textContent).toBe("1");
	expect(labels[1]?.textContent).toBe("1");
	await unmount();
});

test("defer cleans up with the nearest scope", async () => {
	const cleanups: string[] = [];
	const Widget = component(function* () {
		defer(() => cleanups.push("widget"));
		const root = document.createElement("div");
		root.textContent = "widget";
		return root;
	});
	const { node, unmount } = mountTree(() => {
		const box = document.createElement("div");
		box.append(materialize(Widget()));
		return box;
	});
	await settle();
	expect(node.textContent).toBe("widget");
	expect(cleanups).toEqual([]);
	await unmount();
	expect(cleanups).toEqual(["widget"]);
});

test("materialize maps success without slots", async () => {
	const child = Safe.call(() => Promise.resolve("done"));
	const { node, unmount } = mountTree(() => {
		const box = document.createElement("div");
		box.append(materialize(child));
		return box;
	});
	await settle();
	expect(node.textContent).toBe("done");
	await unmount();
});

test("materialize covers pending with onSuspense", async () => {
	const child = Safe.call(() => new Promise<string>(() => {}));
	const { node, unmount } = mountTree(() => {
		const box = document.createElement("div");
		box.append(materialize(child, { onSuspense: () => "loading" }));
		return box;
	});
	await settle();
	expect(node.textContent).toBe("loading");
	await unmount();
});

test("materialize renders the fail arm through onFail without bubbling", async () => {
	const child = Safe.call(
		() => Promise.reject("nope"),
		(thrown) => `failed:${String(thrown)}`,
	);
	const { node, unmount } = mountTree(() => {
		const box = document.createElement("main");
		box.append(materialize(child, { onFail: (error) => `caught:${String(error)}` }));
		const sibling = document.createElement("p");
		sibling.textContent = "sibling";
		box.append(sibling);
		return box;
	});
	await settle();
	expect(node.textContent).toContain("caught:failed:nope");
	expect(node.textContent).toContain("sibling");
	await unmount();
});

test("materialize contains die at the mount point and reports it", async () => {
	const defects: unknown[] = [];
	const child = Safe.call(
		() => Promise.reject("gone"),
		(thrown) => {
			throw thrown;
		},
	);
	const { node, unmount } = mountTree(
		() => {
			const box = document.createElement("main");
			box.append(materialize(child, { onDie: () => "dead" }));
			return box;
		},
		{ onDefect: (defect) => defects.push(defect) },
	);
	await settle();
	expect(node.textContent).toBe("dead");
	expect(defects).toEqual(["gone"]);
	await unmount();
});

test("die without onDie leaves an empty slot and still reports", async () => {
	const defects: unknown[] = [];
	const Boom = component(function* () {
		throw new Error("boom");
	});
	const { node, unmount } = mountTree(
		() => {
			const box = document.createElement("main");
			const aside = document.createElement("p");
			aside.textContent = "rest";
			box.append(materialize(Boom()), aside);
			return box;
		},
		{ onDefect: (defect) => defects.push(defect) },
	);
	await settle();
	expect(node.textContent).toBe("rest");
	expect(defects.length).toBe(1);
	expect((defects[0] as Error).message).toBe("boom");
	await unmount();
});

test("defer outside an ambient scope throws", () => {
	expect(() => defer(() => {})).toThrow();
});

test("toNode maps values to nodes", () => {
	expect(toNode("x").nodeType).toBe(document.createTextNode("x").nodeType);
	expect(toNode(null).nodeType).toBe(document.createComment("").nodeType);
	const el = document.createElement("b");
	expect(toNode(el)).toBe(el);
	const fragment = toNode(["a", ["b"]]);
	expect(fragment.textContent).toBe("ab");
});

test("jsx builds elements with props and children", async () => {
	const count = signal(1);
	const { node, unmount } = mountTree(() =>
		jsx("button", {
			"data-count": true,
			class: "btn",
			onClick: () => {},
			children: () => `n:${count()}`,
		}),
	);
	expect(node.nodeName).toBe("BUTTON");
	expect((node as Element).getAttribute("class")).toBe("btn");
	count(2);
	expect(node.textContent).toBe("n:2");
	await unmount();
});

test("ref callback fires synchronously with the created element", async () => {
	const refs: Element[] = [];
	const connected: boolean[] = [];
	const { node, unmount } = mountTree(() =>
		jsx("input", {
			ref: (el: Element) => {
				refs.push(el);
				connected.push(el.isConnected);
			},
		}),
	);
	expect(refs.length).toBe(1);
	expect(refs[0]).toBe(node as Element);
	expect(connected).toEqual([false]);
	await unmount();
});

test("defer inside a ref callback binds to the component scope", async () => {
	const events: string[] = [];
	const Widget = component(function* () {
		const root = document.createElement("div");
		root.textContent = "widget";
		setProp(root, "ref", (el: Element) => {
			events.push(`mounted:${el === root}`);
			defer(() => events.push("unmounted"));
		});
		return root;
	});
	const { node, unmount } = mountTree(() => {
		const box = document.createElement("div");
		box.append(materialize(Widget()));
		return box;
	});
	await settle();
	expect(node.textContent).toBe("widget");
	expect(events).toEqual(["mounted:true"]);
	await unmount();
	expect(events).toEqual(["mounted:true", "unmounted"]);
});

test("ref object-box assigns current", async () => {
	const box: { current?: Element } = {};
	const { node, unmount } = mountTree(() => jsx("input", { ref: box }));
	const input = node as Element;
	expect(box.current).toBe(input);
	await unmount();
	expect(box.current).toBe(input);
});
