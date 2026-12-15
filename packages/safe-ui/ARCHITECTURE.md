# Architecture — @gjuoun/safe-ui

The reactive graph and DOM layer on top of `@gjuoun/safe-ts`. Everything here is semantics the
code cannot carry in comments — this package's sources have none. The core's own semantics live
in `packages/safe-ts/ARCHITECTURE.md`; this document covers the signal graph and everything
above it.

## The signal layer

`src/signal.ts` is a dependency graph, not a fiber: `signal`/`computed`/`watch`
are nodes, reads register on an observer stack, writes mark downstream and
flush. `batch` defers the flush so an observer sees the end state; `untrack`
reads without registering; `peek` and `subscribe` are host-protocol ports
(`useSyncExternalStore` glue), not user API. `watch` is the only manual
endpoint — `insert` and `materialize` are its engine, and an `effect` export
is deliberately absent.

Propagation is push-mark + value-gated recompute: a write marks downstream
computeds dirty, and each marked computed recomputes immediately — only a
value that actually changed propagates further, so a recomputation that
yields the same value (by its comparator) suppresses its whole downstream
edge. Only computeds with subscribers are ever marked, so the graph's
laziness is preserved: unread demand is no demand, and a computed orphaned
mid-mark is swept off its sources at flush end and re-links on next read.
Diamonds stay glitch-free because reads inside a recompute pull sibling
dependencies clean before they are visited. Both `signal` and `computed`
take `{ equals }` — default `Object.is` — the comparator that decides
whether a write or a recompute counts as a change. A cycle still throws at
read. Activation and release are deferred to microtasks so an observer
re-run never observes its own churn.

`task(fn)` hangs a `Safe` in the graph as `Mount<A, E>` —
`initial | pending(previous?) | Outcome`. Lazy by subscription: the first
tracked reader activates a run (zero-argument `fn` only; an argument-taking
`fn` waits for `task.call(args)`, which runs imperatively and writes back),
the last unsubscriber aborts the in-flight run, and a dependency change
aborts the old run and starts a new one with `pending.previous` carrying the
last settled outcome. Interrupted outcomes are discarded — they are the
side effect of a parent abort, not UI state — so races resolve themselves.
`Mount` adds no new error type: the four `Outcome` arms are the state space.

## The rendering layer

`src/` is Solid-shaped, not React-shaped: no VDOM, no diff, no re-runs.
Components run once; a dynamic point is `insert(parent, accessor)` — a
`watch` whose region lives between two comment nodes and is replaced in
place, so arrays and fragments swap correctly. Function-valued props take
the same path through `setProp`; `on*` props are event listeners instead; a
`ref` prop is neither — its callback or box runs synchronously with the fresh
element, so a `defer` inside it binds to the component's own scope.
JSX compiles with TypeScript's own automatic runtime — `jsxImportSource` is this package, resolved in-repo through `tsconfig` `paths` to
`src/jsx-runtime.ts` (which also answers `jsx-dev-runtime` for bundlers) and shipped to
consumers as the `./jsx-runtime` subpath
— and the convention is explicit: a dynamic slot receives the accessor
itself, `{count}`, never the value `{count()}`.

`Safe.component(fn)` — the ui entry re-exports the core `Safe` class
extended with `component` — turns a generator into `Safe<Node, E>`, one
fresh scope per materialized instance. `materialize` wraps that Safe in a
`task` and maps the Mount arms onto the region: `initial` and `pending`
render the `onSuspense` slot, `success` renders the node, `fail` renders
`onFail` — required by type whenever `E` is not `never`; consume `E` first
(`catchTag`) or give the slot — and `die` reports through `render`'s
`onDefect` (falling back to `console.error`) and renders `onDie` or an empty
slot. Containment happens at that mount point and nowhere else: plain
`Safe.try` bodies keep safe-ts's die semantics, and a runtime fail with no
`onFail` (an untyped caller) is reported and rendered empty rather than
thrown, so an async settle never becomes an unhandled rejection.

Ownership is ambient: `materialize` pushes a fresh `Ctx` around the
component's synchronous body, so `defer`, `insert` watches and event
listeners bind to the instance, and closing that ctx — when the arm is
replaced or the region is torn down — releases them in cascade. The stack
exists only in synchronous windows: a component resumed after an async
`yield*` is outside it, and registering there throws; async components
fetch first and render statically, reactive refresh belongs to `task`.
`render` pushes the run's root scope the same way, so the tree lives
exactly as long as the run that mounted it — the mount idiom therefore
ends in a `Safe` that never settles until abort.

## List diff, context, and control flow

`insert` treats an accessor returning an array of nodes as a keyed region:
leaving nodes are removed, arriving nodes are inserted, and a cursor walks
the new order so a node already in position is never touched — moves cost
one `insertBefore`, survivors keep listeners, scopes and focus. Any other
array value falls back to whole-region replacement, so nested static arrays
behave as before.

`mapArray(list, mapFn)` produces that node array. Items are keyed by
reference (Solid's `For` semantics — duplicate primitives collapse); each
item owns a `Ctx`, pushed around the single `mapFn` call so a `defer`
inside the render function lands on the item, and closed the moment the
item leaves the list. The index is a private signal per item, updated on
diff, so `index()` reads live positions. An empty list renders the fallback
(built once, reused). `<For each fallback>` is a fragment carrier that
inserts one `mapArray` region.

`indexArray` is the positional twin: the entry lives at index `i`, the
map runs once per position, and each entry holds a private item signal that
is written in place on every diff — `mapFn(item: () => T, index: number)`
receives an accessor for the value and a static index. Items are the moving
part, nodes are not; trailing entries close their scopes when the list
shrinks. It exists for exactly the case `mapArray` cannot express —
duplicate or value-equal items, `["a","b","a"]`, where reference identity
says nothing. `<Index each fallback>` mirrors `<For>`.

Scopes carry a parent link. `pushScope` records the previous top — during
normal construction that is the enclosing component — and callers that give
birth at flush time pass the owner explicitly: `materialize` re-arms,
`mapArray` items, and `Show`/`Switch` branches all link back to the scope
they were created in. `provide(key, value)` writes a per-scope registry at
the ambient top; `use(key)` walks the parent chain from the top and throws
when nothing matches — reads happen in synchronous windows, event handlers
and async continuations carry no ambient scope. Keys are `contextKey<T>()`
or raw strings/symbols; the typed helper is the one that carries `T`.

`Show` and `Switch` return accessors for child positions. A branch is
instantiated only when its condition is the first true one — the thunk runs
once per activation inside a fresh branch scope, stays mounted while the
condition holds, and its scope closes on toggle-away or region teardown.
`Switch` short-circuits: conditions after the first match are not even
read, so their dependencies are untracked until they matter.
`splitProps(props, ...keys)` is the rest-props helper: picked values
become accessors (functions pass through, statics wrap in `() => v`), the
rest object is untouched for forwarding.

## The host boundary

Every node creation and prop write goes through `Host` (`src/host.ts`): the renderer
never references `document`. `Host` is DOM-typed (Element / Node / Comment /
DocumentFragment) — a *context* seam, enough for SSR and for concurrent server renders;
it is NOT the portable cross-platform seam, which would need opaque handles (deferred
to the cross-platform spike). `Host` carries the create ops plus `setProp`,
`bindListener`, `applyRef`, `applyDirective`; `render` binds it to the run's
scope, `scopedChild` re-binds it around the component body so async continuations
resolve the same backend. The DOM host is the default; `@gjuoun/safe-ssr`'s string
backend is a second host — same renderer, different node factory. `uniqueId` mints
per render ctx (`WeakMap<Ctx, number>`), so server and client produce identical
id sequences for identical trees.

A prop named `use:name` never becomes an attribute: it names a directive —
a function invoked once at element creation. A bare function value receives
`(el, () => value)`; a `[fn, arg]` tuple receives `(el, () => arg)`. It
is the reusable twin of the `ref` callback: element-attached behavior a
component composes by prop name rather than by inheritance.
`uniqueId()` mints stable `safe-N` ids for aria/for wiring — a module
counter suffices because nothing renders twice for the same tree.

`store(initial)` in `src/store.ts` is the nested fine-grained case the
signal layer deliberately lacks: a `signal` wrapping an object can only
swap it whole, so deep reads cannot distinguish `user.name` from
`user.age`. The store builds on the existing graph instead of beside it —
a `WeakMap` gives every raw target a per-key `signal(0)` version tick
(plus one ownKeys tick), reads tick their key's signal inside whatever
observer is current, and writes bump it. Reads are therefore path-scoped:
`store.user.name` tracks `name` and `user`, never `age`; a write
notifies only dependents of that exact key. Nested objects are proxied
lazily — a raw object wraps on first read through a `WeakMap`-memoized
proxy, a stored proxy unwraps to raw on write, and the `RAW` symbol escape
makes re-wrapping a no-op, so identity is stable and nothing double-proxies.
Array mutation needs no special-casing: `push`/`splice`/`pop` decompose
into ordinary set traps on index keys plus `length` (index writes past the
end bump `length` explicitly, since the trap never observes the internal
length update). `has` and `ownKeys` tick the same table, so `in`,
`Object.keys` and spread stay reactive. `unwrap(store)` deep-copies to
plain objects — raw targets, cycle-safe — for serialization and snapshots.
`produce`/`reconcile` stay unimplemented: exact-key writes plus `batch`
cover the bulk-update need.
