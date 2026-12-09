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

## One `Safe`, extended — not patched

This package exports its own `Safe`: the core statics extended with one member,
`Safe.extend(CoreSafe, { component })`. It is a copy, so the core import never gains `component`:

```ts
import { Safe as CoreSafe } from "@gjuoun/safe-ts";
import { Safe } from "@gjuoun/safe-ui";

Safe.component; // the member this package adds
Safe !== CoreSafe; // true — core statics resolve through its prototype
CoreSafe.component; // undefined — nothing was patched
```

Import `Safe` from this package whenever you want components. The UI entry is still a real side
effect (`sideEffects: ["./dist/ui.js"]`) because it owns the reactive graph — do not let a bundler
drop it.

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

There is no new lifecycle primitive. `Safe.defer` and `Scope` are the whole story: every subscription,
listener and binding registers on the scope that owns it, so aborting the root run unmounts the tree.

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

The last step is the one worth understanding: a `Safe.try` body that returns closes its own `Scope` and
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
