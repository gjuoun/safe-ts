# 10 · UI layer report

What the `feat/ui-signal` branch landed: a pure signal reactive layer and a
minimal DOM rendering layer, green on every gate. This chapter reports the
surface, the semantics, the evidence and the limits; the design notes behind
the semantics live in [ARCHITECTURE.md](../../../safe-ui/ARCHITECTURE.md), and the
walkthrough is [11-getting-started-ui.md](./11-getting-started-ui.md).

## What was built

**`packages/safe-ui/src/signal.ts` — the reactive layer** (~430 lines, no fibers):

| export | role |
|---|---|
| `signal(v)` | dual-call state: `s()` reads, `s(v)` writes; `peek()` and `subscribe(cb)` are host-protocol ports |
| `computed(fn)` | lazy derived value; reads track through an observer stack, recompute on demand |
| `task(fn)` | hangs a `Safe` in the graph as `Mount<A, E>`; `task.call(args)` is the imperative entry |
| `watch(fn, cb)` | the one manual endpoint: tracked subscription, fires immediately and on change |
| `batch(fn)` / `untrack(fn)` | merged flush / unregistered reads |
| `Mount<A, E>` | `initial \| pending(previous?) \| Outcome<A, E>` — the state space of a task |

**`packages/safe-ui/src/` — the render layer** (no VDOM, components run once):

| module | role |
|---|---|
| `insert.ts` | `insert(parent, child, marker?)` — the one binding primitive; `materialize(safe, slots)` — Safe → live region |
| `props.ts` | `setProp` — reactive class/attribute props, `on*` event listeners, `ref` callback/box; `splitProps` rest-props helper |
| `component.ts` | `Safe.component(fn)` — generator body → `Safe<Node, E>`, one scope per instance |
| `defer.ts` | the ambient scope stack, `defer`, the defect handler chain |
| `render.ts` | `render(input, { onDefect? })` — root scope for a tree |
| `jsx-runtime.ts` | `jsx`/`jsxs`/`jsxDEV`/`Fragment` + the `JSX` namespace for `tsc` |
| `list.ts` | `mapArray(list, mapFn)` — reference-keyed diff, per-item scope, live index; `<For>` wraps it |
| `context.ts` | `provide`/`use` — context over the ambient scope chain; `contextKey<T>()` |
| `control.ts` | `Show`/`Switch`/`Match` — branch-lazy conditionals returning accessors |
| `index.ts` | the `@gjuoun/safe-ui` surface: core `Safe` activated with `component`, plus the signal layer exports |

## The semantics in short

**A lazy graph, not a scheduler.** Reads register on an observer stack;
writes mark downstream computeds dirty and enqueue live watchers. A watcher's
read pulls whatever it needs, so every observer sees post-write state —
diamonds notify each observer once per flush, cycles throw at read. A computed
left dirty with no subscribers is swept off its sources at flush end:
unread is unneeded. Task activation and release are deferred to microtasks,
so an observer re-run never observes its own churn.

```ts
import { computed, signal, watch } from "@gjuoun/safe-ui";

const count = signal(1);
const double = computed(() => count() * 2);
const seen: number[] = [];
const unsub = watch(() => double(), (value) => seen.push(value));
count(2);
unsub();
```

**An ambient scope stack.** `render` pushes the run's root scope;
`materialize` pushes a fresh scope around each component's synchronous body.
Everything that registers — `defer`, `insert` watches, event listeners, `ref`
callbacks — binds to the top of that stack, so teardown cascades: abort the run and the
tree's subscriptions, tasks and DOM detachments all fire. The stack exists
only in synchronous windows; registering after an async `yield*` resumes
throws.

**Mount is the four `Outcome` arms.** `task` runs its `Safe` through
`Runtime.run` with its own controller: the first tracked reader starts the
run, the last unsubscriber aborts it, a dependency change aborts the old run
and starts a new one (interrupted outcomes are discarded — races resolve
themselves), and `pending` carries the last settled outcome so the UI need
not flash back to a loading state.

```ts
import { Safe } from "@gjuoun/safe-ts";
import { type Mount, task } from "@gjuoun/safe-ui";

const user = task(() => Safe.ok("ada"));
const mount: Mount<string, never> = user.peek();
```

**Slots at the mount point.** `materialize` maps the arms:
`initial`/`pending` → the optional `onSuspense` slot, `success` → the value,
`fail` → `onFail` — required by type whenever `E` is not `never`: consume `E`
first (`catchTag`) or give the slot — and `die` → `reportDefect` (the
`render` `onDefect` handler, else `console.error`) plus the optional `onDie`
slot or an empty node. Containment happens at that boundary and nowhere
else: business-layer `Safe.try` bodies keep safe-ts's die semantics. A
runtime fail with no `onFail` — an untyped caller — is reported and rendered
empty, never thrown, so an async settle cannot become an unhandled rejection.

**`defer` has three levels, one semantic.** Inside a generator body
(`Safe.try`, `Safe.component`): `yield* Safe.defer(fn)`. Inside a plain
function component or the render pass: `defer(fn)` — ambient, binds to the
nearest enclosing component scope. Outside any owner: keep the unsubscribe
yourself. Same rule the whole way down: cleanup lives as long as the scope
that owns it.

## Gate evidence

| gate | evidence |
|---|---|
| tests | 172 pass, 0 fail (`bun test`): 38 new in round one, 13 more in round two (list diff, context, control flow, splitProps) |
| guardrail | `bun run check` → `guardrail: all gates green` (typecheck → biome → no-comments → test → docs:check) |
| build | `bun run build` → `dist/index.js`, `dist/ui.js`, both `.d.ts` |
| mount | `verify-ui-mount.ts` on the browser bundle: mount ok, click ok (`0 ×2 = 0 → 1 ×2 = 2`), task ok (`loading… → user-1`) |
| source | zero comments in `.ts`; zero `as` in `examples/` (the no-comments and no-as gates) |

Five commits on `feat/ui-signal`, one per step, each leaving the repo green:

```text
88815c5 feat(ui): signal core
9399d58 feat(ui): task and Mount
4835485 feat(ui): dom rendering core
41b711b feat(ui): html mount demo
07b74a1 feat(ui): export surface and docs
```

Round two — the keyed list diff, scope-chain context, branch-lazy control
flow and `splitProps` — ships as four further commits.

## Known limitations

- **JSX dynamic slots take accessors, not values.** `{count}`, not
  `{count()}` — a call is evaluated once, at build time. The automatic
  thunk-wrapping transform is a later compiler upgrade, not a runtime change.
- **No VDOM.** Static structure is built once; dynamic points replace
  themselves between comment markers. `mapArray` keys items by reference —
  duplicate primitives collapse, and there is no `key` prop — and components
  never re-run: reactive refresh belongs to `task`, not to re-executing a
  component body.
- **Ambient `defer` throws outside an owner scope.** Registering after an
  async `yield*` resumes, or at module top level, is a programming error
  surfaced immediately, not a silent leak.
- No SSR/hydration, no Suspense boundary component, no `useSyncExternalStore`
  glue (the `peek`/`subscribe` ports are the seam for it).
