# 9 · Internals: the semantics the code used to carry in comments

This chapter holds the design notes that lived in source comments before the
"no comments in code" rule. Read it before changing `src/`.

## `Safe.call` is the only boundary

Everything a Safe can do flows through one constructor:

- `Safe.call(fn)` — `fn` runs at `run` time (lazy, per run). A throw with no
  `mapErr` is a `die` — a defect, never a declared failure.
- `Safe.call(fn, mapErr)` — `mapErr` declared: a throw or rejection becomes
  `fail(mapErr(thrown))`.
- `Safe.call` rejects a generator function: sequencing is `Safe.try`'s job, and
  accepting one here would silently misroute it.
- The scheduler given to `fn` is the run's own `CallScheduler`: sleeps, timers
  and `onCancel` are bound to the run's signal and clock, so a cancellation is
  not an extra listener on every call.

`sealed = true` on a call means its promise already converts rejections into
`Outcome`, so `exec` need not wrap it — a hot-path shortcut.

## `Safe.try`: sequencing and the implicit scope

`Safe.try` runs a generator body:

- `yield* safe` drives the Safe and resumes with its value; a non-success
  Outcome stops the body.
- `yield safe` (plain yield) is the hot-path form — skips `yield*`'s delegation
  loop, ~26 ns per step; the value arrives as `TNext`, so it needs a cast.
- The body is lazy: nothing runs until `run`, and each `run` runs it again —
  which is what `retry` relies on.

**Implicit owner:** the body runs in a fresh `Ctx` that closes when the body
produces its Outcome — success, failure, defect or interrupt. `Safe.defer`
registers there, so a `defer` inside a `try` settles at the body exit — the
`using`-block boundary. This is a semantic choice: resources live exactly as
long as the code that uses them.

## `Safe.defer`: the one cleanup primitive

Two overloads, one rule — "the last argument is what runs at scope exit":

```ts
import { Safe } from "@gjuoun/safe-ts";

declare const metrics: { end(tag: string): void };
declare const open: () => Safe<{ close(): void }, never>;

const program = Safe.try(function* () {
  yield* Safe.defer((outcome) => metrics.end(outcome._tag));
  const conn = yield* Safe.defer(open(), (c, outcome) => c.close());
  return conn;
});
```

**Why the two-arg form exists:** if acquire and registration were two yields, an
abort between them would leave a live resource with no release. The two-arg
form runs `acquire` under `NEVER_ABORTED` and registers the release in the
same step — either nothing was taken, or it was taken and a release is
registered. Registration precedes the interrupt check: an already-aborted run
still records the finalizer.

`Pipe.defer(fn)` is the same idea bound to one Safe — it needs no scope and
fires the moment that Safe settles.

## Fused methods: `map`, `flatMap`, `tap`, `catchAll`

`Safe.try` costs roughly 59 ns for every `yield*` it steps through — the generator
machinery, not the driver, is what a sequencing chain pays. The four instance
methods skip the generator entirely: each call appends one op to a single list per
chain, and the driver walks that list in a flat loop, so a ten-step pipeline
allocates one buffer instead of ten nested Safes.

```ts
import { Safe } from "@gjuoun/safe-ts";

const lookup = (id: number) => Safe.call(() => ({ id, name: "demo" }));

const program = Safe.call(() => 7)
  .map((n) => n + 1)
  .flatMap((n) => lookup(n))
  .tap((user) => String(user.name))
  .catchAll(() => Safe.call(() => ({ id: 0, name: "fallback" })));
```

The rules that make the list safe, and that a later change must not undo:

- **`flatMap` and `catchAll` drive their Safe inline** in the current `ctx` — the same
  scope, the same signal. A `Safe.defer` registered inside a `flatMap` body therefore
  releases with the surrounding run, not later.
- **The tail is owned by one chain.** Appending writes into the shared buffer only
  while `ops.length === count`; a second append from the same intermediate node copies
  first, so branching (`a.map(f)` and `a.map(g)`) never corrupts either side.
- **An async op switches the walk to a promise chain** that still applies the remaining
  ops in order; a rejection becomes `die`, as at every other boundary.
- **A throw in `map` or `tap` is a `die`**, exactly like a throw in `Safe.call` without
  a `mapErr`.

## `Runtime.runSync`: the sync entry

`Runtime.run` returns a promise. `Runtime.runSync` refuses to: if the program reaches a
promise, or a finalizer does, it returns a `die` carrying a `TypeError` that names
`Runtime.run`, rather than hiding the asynchrony.

```ts
import { Runtime, Safe } from "@gjuoun/safe-ts";

const sync = Runtime.runSync(
  Safe.try(function* () {
    return (yield* Safe.ok(2)) * 3;
  }),
);
```

Both entries share one runner — the same scope, the same `Outcome` normalization, the
same finalizer ordering; the sync entry only asserts that nothing deferred.

## What the hot path must not re-learn

- **`sealed`** marks a body whose promise already maps rejections to `Outcome`, so
  `exec` skips a `.then` for it. Unsealing an internal combinator costs one allocation
  per call.
- **Marker checks go through `instanceof`, never a property probe.** Probing a `.fast`
  field on every yielded value was a polymorphic load worth ~13% of the `success` lane.
- **Outcome arms stay small.** A monomorphic four-field `Outcome` regressed the same
  lane; the four arms keep their own shapes and only `interrupt` is a frozen singleton.
- **A synchronously settled body must not touch an `AbortController`.** `abort()` costs
  ~950 ns against ~90 ns to construct one, so `timeout` returns such a body without
  arming a timer or aborting.
## `Outcome`: four arms, one classification

`success | fail | die | interrupt` — every way work can end, flat, no nesting.
`die` is a defect: a throw nobody declared. `interrupt` is cancellation.
Returning `Outcome` itself from a yield (rather than a wrapper) saves one
allocation per step.

## Owners and finalizers

The owner is the `Ctx` itself: it collects `Finalizer`s and runs them LIFO when
it closes. There is no separate lifecycle object to pass around, and `Safe.defer`
is the only way to add one.

- Every finalizer runs even if an earlier one throws.
- A throwing finalizer turns a `success` into `die`; any other outcome keeps
  its own cause.
- `run` creates the root `Ctx`; `Safe.try` derives a fresh one per body; `retry`
  derives one per attempt — resources from a failed attempt are released before
  the next.

## Interruption: cooperative, not forced

`uninterruptible` masks the run's signal for a region; `interruptible`
restores it inside. An abort during a mask is observed at the mask's exit —
the outcome becomes `interrupt`, and a `die` stays a `die`. Stopping is
signal-cooperative: a body that ignores its signal keeps running until it
settles.

## Extending `Safe`: augmentation plus activation

A package that adds a member to the statics surface (`safe-ui`'s `component`,
`safe-adapters`'s `zod`) does two things together: `declare module
"@gjuoun/safe-ts" { interface SafeStatics { … } }` augments the core's declared
seam, and the module body runs `Object.assign(CoreSafe, { … })` — activation.
There is exactly one `Safe` object in any program; importing the extending
package is what installs the member on it.

- `SafeStatics` is the empty-interface seam the core exposes for exactly this
  (`interface SafeStatics extends SafeBaseStatics {}`). It exists to be
  augmented.
- One object means composition is free: two extending packages imported in one
  program both land on the same `Safe`, typed and present.
- The cost is discipline. Augmentation is program-wide while activation is
  import-graph-local, so a file that never loads the extending module can still
  typecheck the member. The convention: import extension subpaths once at the
  app entry, and in test setup. The extending package marks the module as a
  side effect so a bundler cannot drop it.
- This replaced a copy-on-extend helper (`Object.assign(Object.create(self),
  members)`). The copy made each extension a distinct object: statics visible
  only through the prototype chain, `Object.keys` blind to core members, and
  no way to compose two extensions into one object. Correct-by-isolation, wrong
  in practice — the mechanism was inverted and the helper deleted.

## The driver

`drive` pumps the generator: sync loop for sync steps, async continuation the
moment a step's promise is real. On a non-success step or an aborted signal it
calls `it.return()` — which runs every `finally` in the body, async ones
awaited — then folds the outcome through `closedOutcome` (a throwing finally
is a defect only when the body succeeded).
