import { afterEach, beforeEach, expect, test } from "bun:test";
import { type Outcome, Runtime, Safe } from "@gjuoun/safe-ts";
import { Window } from "happy-dom";
import {
	component,
	computed,
	contextKey,
	defer,
	For,
	Index,
	indexArray,
	insert,
	Match,
	mapArray,
	materialize,
	provide,
	render,
	Show,
	Switch,
	setProp,
	signal,
	splitProps,
	store,
	toNode,
	uniqueId,
	unwrap,
	use,
	watch,
} from "../src/index.ts";
import { jsx } from "../src/jsx-runtime.ts";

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
		insert(box, [materialize(Counter()), materialize(Counter())]);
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
		insert(box, materialize(Widget()));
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
		insert(box, materialize(child));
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
		insert(box, materialize(child, { onSuspense: () => "loading" }));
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
		insert(box, materialize(child, { onFail: (error) => `caught:${String(error)}` }));
		const sibling = document.createElement("p");
		sibling.textContent = "sibling";
		insert(box, sibling);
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
			insert(box, materialize(child, { onDie: () => "dead" }));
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
			insert(box, [materialize(Boom()), aside]);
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
		insert(box, materialize(Widget()));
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

test("mapArray adds and removes items without touching siblings", async () => {
	const one = { id: 1 };
	const two = { id: 2 };
	const three = { id: 3 };
	const items = signal<readonly { id: number }[]>([one, two, three]);
	const rendered: number[] = [];
	const { node, unmount } = mountTree(() => {
		const box = document.createElement("ul");
		insert(
			box,
			mapArray(items, (item) => {
				rendered.push(item.id);
				const li = document.createElement("li");
				li.textContent = `item-${item.id}`;
				return li;
			}),
		);
		return box;
	});
	const lis = () => [...(node as Element).querySelectorAll("li")];
	const before = lis();
	expect(before.map((li) => li.textContent)).toEqual(["item-1", "item-2", "item-3"]);
	items([one, three]);
	const afterRemove = lis();
	expect(afterRemove.map((li) => li.textContent)).toEqual(["item-1", "item-3"]);
	expect(afterRemove[0]).toBe(before[0]);
	expect(afterRemove[1]).toBe(before[2]);
	items([{ id: 0 }, one, three]);
	const afterAdd = lis();
	expect(afterAdd.map((li) => li.textContent)).toEqual(["item-0", "item-1", "item-3"]);
	expect(afterAdd[1]).toBe(before[0]);
	expect(afterAdd[2]).toBe(before[2]);
	expect(rendered).toEqual([1, 2, 3, 0]);
	await unmount();
});

test("mapArray reorders without rebuilding", async () => {
	const one = { id: 1 };
	const two = { id: 2 };
	const three = { id: 3 };
	const items = signal([one, two, three]);
	let renders = 0;
	const { node, unmount } = mountTree(() => {
		const box = document.createElement("ul");
		insert(
			box,
			mapArray(items, (item) => {
				renders++;
				const li = document.createElement("li");
				li.textContent = `item-${item.id}`;
				return li;
			}),
		);
		return box;
	});
	const lis = () => [...(node as Element).querySelectorAll("li")];
	const before = lis();
	items([three, one, two]);
	const after = lis();
	expect(after.map((li) => li.textContent)).toEqual(["item-3", "item-1", "item-2"]);
	expect(renders).toBe(3);
	expect(after[1]).toBe(before[0]);
	expect(after[2]).toBe(before[1]);
	await unmount();
});

test("mapArray closes only the leaving item's scope", async () => {
	const cleanups: number[] = [];
	const one = { id: 1 };
	const two = { id: 2 };
	const items = signal([one, two]);
	const { node, unmount } = mountTree(() => {
		const box = document.createElement("ul");
		insert(
			box,
			mapArray(items, (item) => {
				defer(() => cleanups.push(item.id));
				const li = document.createElement("li");
				return li;
			}),
		);
		return box;
	});
	expect(cleanups).toEqual([]);
	items([two]);
	expect(cleanups).toEqual([1]);
	expect((node as Element).querySelectorAll("li").length).toBe(1);
	await unmount();
	expect(cleanups).toEqual([1, 2]);
});

test("provide and use resolve through nested component scopes", async () => {
	const theme = contextKey<string>("theme");
	const seen: string[] = [];
	const Inner = component(function* () {
		seen.push(use(theme));
		return document.createElement("div");
	});
	const Outer = component(function* () {
		provide(theme, "dark");
		const box = document.createElement("section");
		insert(box, materialize(Inner()));
		return box;
	});
	const { unmount } = mountTree(() => {
		const box = document.createElement("main");
		insert(box, materialize(Outer()));
		return box;
	});
	await settle();
	expect(seen).toEqual(["dark"]);
	await unmount();
});

test("use returns the nearest registration", async () => {
	const label = contextKey<string>();
	const seen: string[] = [];
	const Inner = component(function* () {
		seen.push(use(label));
		return document.createElement("div");
	});
	const Middle = component(function* () {
		provide(label, "middle");
		const box = document.createElement("div");
		insert(box, materialize(Inner()));
		return box;
	});
	const Outer = component(function* () {
		provide(label, "outer");
		const box = document.createElement("section");
		insert(box, materialize(Middle()));
		return box;
	});
	const { unmount } = mountTree(() => {
		const box = document.createElement("main");
		insert(box, materialize(Outer()));
		return box;
	});
	await settle();
	expect(seen).toEqual(["middle"]);
	await unmount();
});

test("list items resolve context from their owner chain", async () => {
	const label = contextKey<string>();
	const seen: string[] = [];
	const items = signal(["a"]);
	const Region = component(function* () {
		provide(label, "ctx");
		const wrap = document.createElement("div");
		insert(
			wrap,
			mapArray(items, (item) => {
				seen.push(`${item}:${use(label)}`);
				const li = document.createElement("li");
				li.textContent = item;
				return li;
			}),
		);
		return wrap;
	});
	const { unmount } = mountTree(() => {
		const box = document.createElement("main");
		insert(box, materialize(Region()));
		return box;
	});
	await settle();
	expect(seen).toEqual(["a:ctx"]);
	items(["a", "b"]);
	expect(seen).toEqual(["a:ctx", "b:ctx"]);
	await unmount();
});

test("use outside an ambient scope throws", () => {
	const label = contextKey<string>();
	expect(() => use(label)).toThrow();
});

test("use without a provider throws", async () => {
	const present = contextKey<string>();
	const missing = contextKey<string>();
	let thrown: unknown;
	const Owner = component(function* () {
		provide(present, "x");
		try {
			use(missing);
		} catch (error) {
			thrown = error;
		}
		return document.createElement("div");
	});
	const { unmount } = mountTree(() => materialize(Owner()));
	await settle();
	expect(thrown).toBeInstanceOf(Error);
	await unmount();
});
test("mapArray index accessor tracks live positions", async () => {
	const items = signal(["a", "b"]);
	const { node, unmount } = mountTree(() => {
		const box = document.createElement("ul");
		insert(
			box,
			mapArray(items, (item, index) => {
				const li = document.createElement("li");
				insert(li, () => `${index()}:${item}`);
				return li;
			}),
		);
		return box;
	});
	expect(node.textContent).toBe("0:a1:b");
	items(["b", "a"]);
	expect(node.textContent).toBe("0:b1:a");
	await unmount();
});

test("Show instantiates the branch lazily and cleans up on toggle", async () => {
	const on = signal(false);
	let renders = 0;
	const cleanups: string[] = [];
	const { node, unmount } = mountTree(() => {
		const box = document.createElement("div");
		insert(
			box,
			Show({
				when: () => on(),
				children: () => {
					renders++;
					defer(() => cleanups.push("off"));
					const panel = document.createElement("p");
					panel.textContent = "panel";
					return panel;
				},
				fallback: () => "hidden",
			}),
		);
		return box;
	});
	expect(node.textContent).toBe("hidden");
	expect(renders).toBe(0);
	on(true);
	expect(node.textContent).toBe("panel");
	expect(renders).toBe(1);
	expect(cleanups).toEqual([]);
	on(false);
	expect(node.textContent).toBe("hidden");
	expect(cleanups).toEqual(["off"]);
	expect(renders).toBe(1);
	on(true);
	expect(renders).toBe(2);
	await unmount();
	expect(cleanups).toEqual(["off", "off"]);
});

test("Switch runs only the first matching branch", async () => {
	const state = signal("a");
	const renders: string[] = [];
	const { node, unmount } = mountTree(() => {
		const box = document.createElement("div");
		insert(
			box,
			Switch({
				fallback: () => "none",
				children: [
					Match({
						when: () => state() === "a",
						children: () => {
							renders.push("a");
							return "A";
						},
					}),
					Match({
						when: () => state() === "b",
						children: () => {
							renders.push("b");
							return "B";
						},
					}),
				],
			}),
		);
		return box;
	});
	expect(node.textContent).toBe("A");
	expect(renders).toEqual(["a"]);
	state("b");
	expect(node.textContent).toBe("B");
	expect(renders).toEqual(["a", "b"]);
	state("c");
	expect(node.textContent).toBe("none");
	await unmount();
});
test("splitProps preserves accessor-ness", () => {
	const theme = signal("dark");
	const handler = (): void => {};
	const props = { class: () => theme(), id: "root", onClick: handler };
	const [picked, rest] = splitProps(props, "class", "id");
	expect(picked.class).toBe(props.class);
	expect(typeof picked.id).toBe("function");
	expect((picked.id as unknown as () => string)()).toBe("root");
	expect(rest.id).toBeUndefined();
	expect(rest.onClick).toBe(handler);
	expect(rest.class).toBeUndefined();
});
test("For renders items and falls back when empty", async () => {
	const items = signal<readonly string[]>([]);
	const { node, unmount } = mountTree(() => {
		const box = document.createElement("div");
		insert(
			box,
			For({
				each: items,
				fallback: () => "empty",
				children: (item) => {
					const li = document.createElement("li");
					li.textContent = item;
					return li;
				},
			}),
		);
		return box;
	});
	expect(node.textContent).toBe("empty");
	items(["x", "y"]);
	expect(node.textContent).toBe("xy");
	items([]);
	expect(node.textContent).toBe("empty");
	await unmount();
});

test("use: directive runs on element creation with accessor", async () => {
	const calls: string[] = [];
	const directive = (el: Element, arg: () => unknown): void => {
		calls.push(`${el.nodeName}:${arg()}`);
	};
	const { node, unmount } = mountTree(() => jsx("div", { "use:marker": directive }));
	expect(calls).toEqual([`DIV:${directive}`]);
	expect(node.nodeName).toBe("DIV");
	await unmount();
});

test("use: directive tuple passes the argument accessor", async () => {
	const calls: string[] = [];
	const tooltip = (el: Element, arg: () => string): void => {
		el.setAttribute("title", arg());
		calls.push(`tip:${arg()}`);
	};
	const { node, unmount } = mountTree(() => jsx("button", { "use:tooltip": [tooltip, "hello"] }));
	expect((node as Element).getAttribute("title")).toBe("hello");
	expect(calls).toEqual(["tip:hello"]);
	await unmount();
});

test("uniqueId returns stable unique ids", () => {
	const a = uniqueId();
	const b = uniqueId();
	expect(a).not.toBe(b);
	expect(a).toMatch(/^safe-\d+$/);
	expect(a).toBe(a);
});

test("indexArray keeps nodes stable across duplicate values", async () => {
	const items = signal<readonly string[]>(["a", "b", "a"]);
	let renders = 0;
	const { node, unmount } = mountTree(() => {
		const box = document.createElement("ul");
		insert(
			box,
			indexArray(items, (item, index) => {
				renders++;
				const li = document.createElement("li");
				insert(li, () => `${index}:${item()}`);
				return li;
			}),
		);
		return box;
	});
	const lis = () => [...(node as Element).querySelectorAll("li")];
	expect(node.textContent).toBe("0:a1:b2:a");
	const before = lis();
	items(["a", "a", "a"]);
	expect(node.textContent).toBe("0:a1:a2:a");
	expect(renders).toBe(3);
	expect(lis()[0]).toBe(before[0]);
	expect(lis()[1]).toBe(before[1]);
	expect(lis()[2]).toBe(before[2]);
	await unmount();
});

test("indexArray closes trailing scopes on shrink", async () => {
	const items = signal<readonly string[]>(["a", "b", "c"]);
	const cleanups: string[] = [];
	const { node, unmount } = mountTree(() => {
		const box = document.createElement("ul");
		insert(
			box,
			indexArray(items, (item) => {
				defer(() => cleanups.push(item()));
				const li = document.createElement("li");
				li.textContent = item();
				return li;
			}),
		);
		return box;
	});
	items(["a"]);
	expect(cleanups).toEqual(["c", "b"]);
	expect((node as Element).querySelectorAll("li").length).toBe(1);
	await unmount();
	expect(cleanups).toEqual(["c", "b", "a"]);
});

test("Index renders positions and falls back when empty", async () => {
	const items = signal<readonly string[]>([]);
	const { node, unmount } = mountTree(() => {
		const box = document.createElement("div");
		insert(
			box,
			Index({
				each: items,
				fallback: () => "empty",
				children: (item, index) => {
					const li = document.createElement("li");
					insert(li, () => `${index}=${item()}`);
					return li;
				},
			}),
		);
		return box;
	});
	expect(node.textContent).toBe("empty");
	items(["x", "y"]);
	expect(node.textContent).toBe("0=x1=y");
	items([]);
	expect(node.textContent).toBe("empty");
	await unmount();
});

test("store tracks nested paths independently", async () => {
	const state = store({ user: { name: "a", age: 1 }, tag: "x" });
	const seenName: string[] = [];
	const seenAge: number[] = [];
	const unsubName = watch(
		() => state.user.name,
		(v) => seenName.push(v),
	);
	const unsubAge = watch(
		() => state.user.age,
		(v) => seenAge.push(v),
	);
	state.user.name = "b";
	expect(seenName).toEqual(["a", "b"]);
	expect(seenAge).toEqual([1]);
	state.user.age = 2;
	expect(seenAge).toEqual([1, 2]);
	expect(seenName).toEqual(["a", "b"]);
	unsubName();
	unsubAge();
});

test("store array indices and length are tracked", async () => {
	const state = store({ items: ["a"] });
	const seen: string[] = [];
	const unsub = watch(
		() => `${state.items.length}:${state.items.join(",")}`,
		(v) => seen.push(v),
	);
	state.items.push("b");
	expect(seen).toEqual(["1:a", "2:a,b"]);
	state.items[0] = "z";
	expect(seen).toEqual(["1:a", "2:a,b", "2:z,b"]);
	state.items.splice(1, 1);
	expect(seen[seen.length - 1]).toBe("1:z");
	unsub();
});

test("store lazily wraps nested objects without double-proxying", () => {
	const inner = { v: 1 };
	const state = store({ inner });
	expect(state.inner).toBe(state.inner);
	expect(state.inner).not.toBe(inner);
	state.inner.v = 9;
	expect(inner.v).toBe(9);
});

test("unwrap returns a plain deep copy", () => {
	const state = store({ user: { name: "a" }, items: [1, 2] });
	const plain = unwrap(state);
	expect(plain).toEqual({ user: { name: "a" }, items: [1, 2] });
	expect(plain.user).not.toBe(state.user);
	plain.user.name = "mutated";
	expect(state.user.name).toBe("a");
	expect(Array.isArray(plain.items)).toBe(true);
});

test("store writes inside computed readers notify only matching paths", async () => {
	const state = store({ a: 1, b: 1 });
	const sum = computed(() => state.a + state.b);
	const onlyA = computed(() => state.a * 10);
	const seen: number[] = [];
	const unsub = watch(
		() => onlyA(),
		(v) => seen.push(v),
	);
	expect(sum()).toBe(2);
	state.b = 5;
	expect(seen).toEqual([10]);
	expect(sum()).toBe(6);
	state.a = 2;
	expect(seen).toEqual([10, 20]);
	unsub();
});
