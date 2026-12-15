# @gjuoun/safe-ui

Fine-grained DOM rendering for [`@gjuoun/safe-ts`](https://github.com/gjuoun/safe-ts) — signals instead
of a scheduler, no VDOM, components that run once.

```sh
bun add @gjuoun/safe-ts @gjuoun/safe-ui
```

The UI package peers on the core, so exactly one `Safe` exists per process.

## What it gives you

| | |
|---|---|
| `signal` / `computed` | read-tracking graph, synchronous flush, no glitches |
| `task` | a `Safe` mounted as a signal; changing its inputs aborts the old run |
| `Mount<A, E>` | `initial` · `pending` · `success` · `fail` · `die` · `interrupt` — one match covers every UI state |
| `Safe.component` | a generator component: `Safe<Node, E>`, one scope per instance |
| `render` / `insert` | the whole render layer: no diff, no re-render, dynamic points are individual bindings |
| `For` / `Show` / `Switch` / `mapArray` | control flow with keyed list diffing |
| `store` / `indexArray` | reactive proxies and indexed arrays |
| `defer` | cleanup registered on the current scope |

## Signal layer

`signal`/`computed`/`task`/`watch`/`batch`/`untrack` ship in this package: reads register on an
observer stack, writes flush synchronously, and a `task` aborts its previous run when its inputs
change. `Mount<A, E>` is what a `Safe` becomes once something observes it: one match covers every
state a subscriber has to handle.

```ts
import { signal, watch } from "@gjuoun/safe-ui";

const count = signal(0);
const unsub = watch(() => count() * 2, (value) => console.log(value));
count(5);
unsub();
```

## One `Safe`, activated — not copied

Importing this package installs `component` on the core `Safe` object itself, through the core's
`SafeStatics` augmentation seam plus `Object.assign`. There is exactly one `Safe` in any program:

```ts
import { Safe as CoreSafe } from "@gjuoun/safe-ts";
import { Safe } from "@gjuoun/safe-ui";

Safe === CoreSafe; // true — one object, activated in place
Safe.component; // the member this package adds, typed through the augmentation
```

Because activation is a module side effect, import this package once at the app entry (and in test
setup) before anything reads `Safe.component`. The entry is a real side effect
(`sideEffects: ["./dist/ui.js"]`) — do not let a bundler drop it.

## JSX

Point `jsxImportSource` at this package — TypeScript's own automatic runtime, no plugin:

```jsonc
{
	"compilerOptions": {
		"jsx": "react-jsx",
		"jsxImportSource": "@gjuoun/safe-ui"
	}
}
```

One convention: a dynamic slot receives the **accessor**, not the value — `{count}`, never `{count()}`.

```tsx
const Counter = Safe.component(function* () {
	const count = signal(0);
	const double = computed(() => count() * 2);
	return (
		<section>
			<p>
				{count} ×2 = {double}
			</p>
			<button type="button" onClick={() => count(count() + 1)}>
				+1
			</button>
		</section>
	);
});
```

## Errors at the mount point

A component whose `E` is not `never` must be given a handler where it is mounted — the type system
requires it:

```tsx
<Stars
	onSuspense={() => <span>loading…</span>}
	onFail={(error) => <span>failed: {error.message}</span>}
	onDie={(defect) => <span>crashed</span>}
/>
```

`fail` is data, not an exception: a component that fails after mount simply becomes a `fail` arm in
its `Mount` signal. `die` is contained at the same slot and reported through `render(input, { onDefect })`.

## Lifecycle

There is no new lifecycle primitive. `Safe.defer` is the whole story: every subscription,
listener and binding registers on the `Ctx` that owns it, so aborting the root run unmounts the tree.

`mount` is the entry that does it for you — one call, the container as an argument, a handle back:

```ts
import { mount } from "@gjuoun/safe-ui";

const app = mount(App, document.getElementById("app")!);

await app.dispose(); // aborts the run, fires every defer, removes the tree
```

`app.done` settles when the run ends, so shutdown is awaitable. Pass `{ signal }` to tie the mount to a
parent lifetime; an abort of that signal disposes it too.

Underneath, `mount` is `render` plus three lines you would otherwise write every time:

```ts
const app = Safe.try(function* () {
	const node = yield* render(App());
	target.appendChild(node);
	yield* Safe.defer(() => {
		node.remove();
	});
	yield* Safe.call((s) => new Promise<void>((resolve) => s.onCancel(resolve)));
});

Runtime.run(app);
```

The last step is the one worth understanding: a `Safe.try` body that returns closes its own `Ctx` and
fires every `defer` inside it, so a mounted tree needs a step that **never settles** until abort. `onCancel`
is that step — unlike a never-resolving promise, it lets the run end cleanly.

`render` stays pure and returns `Safe<Node>`; `mount` is the DOM entry that runs it. Server rendering and
hydration are deliberately absent — a future `hydrate(input, target)` slots in beside `mount` without
changing either.

## Not in this package

No VDOM, no diff, no component re-render, no SSR or hydration, no Suspense, no Portal, no devtools,
no React glue. Those are deliberate omissions, not a roadmap.

## License

MIT.
