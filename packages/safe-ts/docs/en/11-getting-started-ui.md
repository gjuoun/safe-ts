# 11 · Getting started: the UI layer

Ten minutes from `bun install` to a live DOM tree that reacts to signals.
The layer is two pieces: the reactive graph from
[chapter 10](./10-ui-report.md) (`signal`/`computed`/`task`/`watch`) and the
renderer in `src/ui/` — no VDOM, components run once, dynamic slots take
accessors.

## Install and build

```sh
bun install
bun run build
```

`dist/` gets four files: `index.js` + `index.d.ts` (the core), `ui.js` +
`ui.d.ts` (the renderer). The UI surface ships as the `./ui` subpath, and it
re-exports the signal layer, so one import covers a whole component file:

```tsx
import { Runtime } from "@gjuoun/safe-ts";
import { Safe, computed, render, signal, task } from "@gjuoun/safe-ts/ui";
```

## tsconfig

TypeScript's own automatic JSX runtime does the transform — no plugin. Four
settings and a `paths` alias:

```jsonc
{
	"compilerOptions": {
		"lib": ["ESNext", "DOM", "DOM.Iterable"],
		"jsx": "react-jsx",
		"jsxImportSource": "@gjuoun/safe-ui",
		"paths": {
			"@gjuoun/safe-ui": ["./src/ui/index.ts"],
			"@gjuoun/safe-ui/jsx-runtime": ["./src/ui/jsx-runtime.ts"],
			"@gjuoun/safe-ui/jsx-dev-runtime": ["./src/ui/jsx-runtime.ts"]
		}
	}
}
```

`tsc` resolves `@gjuoun/safe-ui/jsx-runtime` through the alias — that module exports
`jsx`/`jsxs`/`jsxDEV`/`Fragment` and the `JSX` namespace `tsc` type-checks
against. Bun's bundler reads the same `paths`: in dev mode its transform
imports the `jsx-dev-runtime` entry, hence the third line. Consuming the
published packages instead of this repo, drop the `paths` block entirely and
install both:

```sh
bun add @gjuoun/safe-ts @gjuoun/safe-ui
```

`@gjuoun/safe-ui` peers on the core, so there is exactly one core `Safe` at
runtime. Importing this package activates `component` on that one object —
interface augmentation plus `Object.assign` — so `Safe` is the same object no
matter which package you import it from. Import the UI package once at the app
entry; after that, every module sees `Safe.component`, typed and present.

## The demo, from scratch

```sh
bun build examples/ui/app.tsx --outdir examples/ui/dist --target browser
open examples/ui/index.html
```

`examples/ui/index.html` loads `./dist/app.js` as a module — one bundle, no
server needed. Headless check:

```sh
bun run ~/.notebook/project/gjuoun/safe-ts/plan/scripts/verify-ui-mount.ts
```

## Step 1 — `signal` and a button

State lives in the closure; the component body runs once. `{count}` passes
the accessor itself (see the convention below); `onClick` is a plain event
listener, wired once and removed with the component's scope.

```tsx
const Counter = Safe.component(function* () {
	const count = signal(0);

	return (
		<button type="button" onClick={() => count(count() + 1)}>
			{count}
		</button>
	);
});

const app = Safe.try(function* () {
	const node = yield* render(Counter());
	document.body.appendChild(node);
	yield* Safe.defer(() => {
		node.parentNode?.removeChild(node);
	});
	yield* Safe.call(() => new Promise<never>(() => {}));
});

Runtime.run(app);
```

The mount idiom is the whole lifecycle story: `render` pushes the run's
root scope, every watch, listener and task binds into it, and the final
`Safe.call` holds the run open. Abort it (drop the controller, exit the
process) and the tree tears down — node removed, watches dead, in-flight
tasks aborted — with no manual cleanup anywhere.

## Step 2 — `computed` and accessor children

Derived state is a `computed`; the graph tracks dependencies by itself,
recomputes only when read, and notifies each observer once per flush.

```tsx
const count = signal(0);
const double = computed(() => count() * 2);

const Counter = Safe.component(function* () {
	return (
		<h1>
			{count} ×2 = {double}
		</h1>
	);
});
```

A write updates exactly the text nodes between the markers — `count(5)`
touches one comment-bounded region, nothing re-renders.

## Step 3 — `task` with `onSuspense` and `onFail`

A `task` hangs a `Safe` in the graph; its value is a `Mount` — `initial`,
`pending`, or an `Outcome`. The component below yields the fetch, so it is
asynchronous for free, and its `E` flows to the mount point:

```tsx
const userId = signal(1);

const fetchUser = (id: number) =>
	Safe.call(
		(): Promise<{ name: string }> => fetch(`/api/user/${id}`).then((r) => r.json()),
		(thrown): ApiErr => errs.network(String(thrown), `/api/user/${id}`),
	);

const UserCard = Safe.component(function* () {
	const data = yield* fetchUser(userId());
	return <p class="card">{data.name}</p>;
});
```

The mount point decides what a failure looks like. `onSuspense` is optional;
`onFail` is required by type whenever `E` is not `never` — consume the error
channel first (`catchTag`) or give the slot:

```tsx
const App = Safe.component(function* () {
	return (
		<main>
			<UserCard
				onSuspense={() => <p class="card">loading…</p>}
				onFail={(error) => <p class="card">failed: {error.network.message}</p>}
			/>
		</main>
	);
});
```

`die` never bubbles past this boundary: it is reported through `render`'s
`onDefect` (else `console.error`) and rendered as `onDie` or an empty slot.
For dep-driven refetch — new `userId`, abort the old request — keep the
`task` at module scope and read it through a `computed`; components fetch
once at mount, `task` is what re-runs.

## `Safe.component`: generator or plain function

```tsx
export type Component<P, E> = (
	props?: P & SlotProps<E> & { children?: Child },
) => Node & Safe<Node, E>;

export function component<P, Y extends Yieldable>(
	body: (props: P) => Generator<Y, Node, any>,
): Component<P, YieldError<Y>>;
```

| | generator (`Safe.component`) | plain function |
|---|---|---|
| body | `yield*` any `Safe` — async data, retries, sequencing | sync, returns `Node` |
| cleanup | `yield* Safe.defer(fn)` per instance | no own scope — binds to the nearest component ancestor |
| error channel | `E` flows to the mount-point slots | none — keep it layout-only |
| use when | the component owns data or resources | it composes other components |

A component's product is both insertable and materializable — use it as a
JSX tag, a child value, or a `materialize` input.

## The convention: pass the accessor, not the call

`{count}` binds; `{count()}` snapshots. A called expression is evaluated
once, when the element is built — correct for static text, dead for dynamic
slots. The same rule holds for props: `class={theme}` binds,
`class={theme()}` does not. The automatic thunk-wrapping transform is a
future compiler upgrade; the runtime contract is the function itself.

## `ref`: element access without escaping the model

`ref` is not an attribute — `setProp` intercepts it. A function value runs
synchronously with the freshly created element (not yet inserted, Solid's
timing); an object value gets `current` assigned:

```tsx
const input: { current?: HTMLInputElement } = {};

const Form = Safe.component(function* () {
	return (
		<main>
			<input ref={input} />
			<input ref={(el) => el.focus()} />
		</main>
	);
});
```

The payoff is third-party glue. A ref callback runs inside the component's
synchronous body, so a `defer` inside it registers on the component's own
scope — the cleanup fires exactly when that component leaves the tree:

```tsx
const Chart = Safe.component(function* () {
	return (
		<canvas
			ref={(el) => {
				const chart = new ChartLibrary(el, { data: series() });
				defer(() => chart.destroy());
			}}
		/>
	);
});
```

No `onCleanup`, no `useEffect` return: the scope that owns the element owns
its teardown.
## Where to go next

- [Chapter 10](./10-ui-report.md) — what shipped, semantics, gate evidence
- [ARCHITECTURE.md](../../ARCHITECTURE.md) — the design notes (observer stack,
  ambient scopes, arm lifecycle, containment)
- [`examples/ui/app.tsx`](../../examples/ui/app.tsx) — the full demo, every
  primitive in one file
- [`test/ui.test.ts`](../../test/ui.test.ts) — the semantics as executable
  claims
