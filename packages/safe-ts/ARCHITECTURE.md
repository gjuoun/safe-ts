# Architecture

One lazy `Safe<A, E>`: a description of work that runs only at `Runtime.run`.
Everything below is semantics the code cannot carry in comments — source files
have none; this document and `docs/en|zh/09-internals.md` are where they live.

## The four pieces

```
Safe<A, E>          a lazy description: succeeds with A, fails with E
Outcome<A, E>       how it ended: success | fail | die | interrupt
Ctx                 the ambient owner: run signal + clock + finalizer list
Scheduler           the run's clock + signal surface given to Safe.call
```

`Ctx` is the only owner there is. `Safe.defer` is the only way to register a
finalizer on it; nothing else about the owner is API.

## `Safe.call` is the only boundary

Every effect enters through one constructor. `fn` runs at `run` time (lazy,
per run). A throw with no `mapErr` is a `die`; declared, it becomes
`fail(mapErr(thrown))`. A generator function is refused — sequencing belongs
to `Safe.try`, and accepting it here would silently misroute the body.

## `Safe.try`: sequencing + an implicit owner

A generator body: `yield* safe` drives it and resumes with the value;
a non-success Outcome stops the body. The body runs in a fresh `Ctx` that
closes when it produces its Outcome — the `using`-block boundary. `Safe.defer`
registers there, so defers inside a `try` settle at the body exit. This is
the semantic choice: a resource lives exactly as long as the code that uses it.

## `Safe.defer`: the one cleanup primitive

```ts
yield* Safe.defer(outcome => cleanup);          // register a finalizer
yield* Safe.defer(acquire, (res, outcome) => release);  // atomic acquire + release
```

The two-arg form runs `acquire` under `NEVER_ABORTED` and registers the
release in the same step — either nothing was taken, or it was taken and a
release is registered. Registration precedes the interrupt check: an
already-aborted run still records the finalizer. `Pipe.defer(fn)` is the
per-Safe twin — no scope needed, fires the moment that Safe settles.

## Outcome: four arms, one classification

`success | fail | die | interrupt` — every way work can end, flat. `die` is a
defect (an undeclared throw); `interrupt` is cancellation. A yield returns
the `Outcome` itself, saving an allocation per step.

## Interruption: cooperative, not forced

`uninterruptible` masks the signal for a region; `interruptible` restores
it inside. An abort during a mask is observed at the mask's exit — outcome
becomes `interrupt`, a `die` stays a `die`. Stopping is signal-cooperative:
a body that ignores its signal keeps running until it settles.

## Owners and finalizers

`run` creates the root `Ctx`; `Safe.try` derives a fresh one per body; `retry`
derives one per attempt — a failed attempt's resources are released before the
next. `Pipe.scoped` gives several bodies a shared owner. Finalizers run LIFO;
a throwing one turns `success` into `die`, any other outcome keeps its cause.

The finalizer list is allocated on the first `defer` and the whole owner is
reachable only through `Ctx`: `@gjuoun/safe-ts/internal` exposes `newCtx`,
`deriveCtx(ctx, { fresh })`, `addFinalizer` and `closeCtx` for the UI packages,
never a lifecycle object of its own.

## The driver

`drive` pumps the generator: sync loop for sync steps, async continuation the
moment a step's promise is real. On a non-success step or an aborted signal it
calls `it.return()` — every `finally` in the body runs, async ones awaited —
then folds through `closedOutcome` (a throwing `finally` is a defect only
when the body succeeded).

## Fused chains: `map`, `flatMap`, `tap`, `catchAll`

A generator step costs ~59 ns (probe-measured) before the driver does anything, so the
four instance methods skip generators altogether. `map`, `tap`, `flatMap` and `catchAll`
are one ops list per chain: the first call wraps the source in a `FusedSafe` carrying a
buffer of ops, later calls append to that buffer, and the body walks it in a flat loop.
A `flatMap` op is the only one that drives another Safe — inline, in the caller's `ctx`,
so the ambient scope and signal still apply.

Three rules hold the shape together:

- **Tail ownership.** Append mutates the shared buffer only when `ops.length === count`;
  a second append from the same intermediate node slices first. Branching is therefore
  safe without refcounting, and a linear chain (the common case) never copies.
- **One async boundary, one promise chain.** If an op returns a promise, the rest of the
  list is applied through `.then` with a single rejection mapper to `die`.
- **`sealed` bodies never reject.** The fused body normalizes every throw at the op, so
  `exec` skips its rejection wrapper.

Fused chains and generator pipelines measure within noise of each other for the same
number of steps (694 vs 714 ns for ten steps) — the win comes from *not* paying the
generator, and both `Safe.try` steps and fused ops end up at ~70 ns per step against
Effect's ~85. A fused chain is floor-bound: one closure call plus one outcome allocation,
so no design reaches 2× Effect at equal work.

## `Runtime.runSync`: the sync entry

`Runtime.run` returns a promise even for a program that never awaits. `Runtime.runSync`
runs the same driver and refuses to defer: if the program or a finalizer touches a
promise, it returns `Outcome.die(TypeError)` naming `Runtime.run` instead of silently
returning a promise. It shares the runner with `run` — same root scope, same outcome
normalization, same finalizer ordering — so the only difference is the assertion. The
benchmark harness routes every sync-only scenario through `runSync` in both lanes,
because comparing an async entry against `Effect.runSyncExit` measures the entry point,
not the library.

## Hot-path rules a future change must not undo

| rule | what it costs to break |
|---|---|
| marker checks use `instanceof`, never a property probe | probing `.fast` on every yielded value cost ~13% of `success` |
| outcome arms keep their own small shapes; only `interrupt` is a frozen singleton | a monomorphic four-field `Outcome` regressed `success` (776 vs 718 ns) |
| a synchronously settled body never touches an `AbortController` | `abort()` is ~950 ns against ~90 ns to construct; it was 5/6 of `retry_timeout` |
| `timeout` arms its timer only after the body goes async, and preserves the deadline with `clock.now()` | arming for a sync body burns a timer per attempt |
| a scope allocates its finalizer list on first `add`, and closes synchronously when every finalizer is sync | `cleanup` paid a promise per run (849 → 636 ns) |
| `NEVER_ABORTED` is defined in `clock.ts`, not `scheduler.ts` | the clock needs it to skip attaching an abort listener no one can fire; a cycle would return |
## Pipe: the Safe → Safe ops

`timeout, retry, defer, scoped, catchTag, uninterruptible, interruptible` —
seven ops, one fold (`Safe.pipe` / `.pipe`). Each is `exec` plus a signal,
a timer or a batch; none needs a fiber loop. `fork`/`join` is the one that
does, and it stays out.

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

## The rendering layer lives in its own package

`@gjuoun/safe-ui` owns the DOM layer — `insert`, `materialize`, `Safe.component`, the jsx
runtime, list diff, context, control flow and the store. Its design is documented in
`packages/safe-ui/ARCHITECTURE.md`; this file stays the core's.

## No comments in source

By rule (`bun run lint` → `scripts/no-comments.ts`), .ts files carry no
comments — not `//`, not `/* */`, not `/** */`. Design intent lives in this
file and `docs/en|zh/09-internals.md`. The lint rule exists because the
compiler's scanner is the only thing that sees comments (trivia never reaches
the AST a GritQL plugin would match against).

## No `as` in userland

`examples/` and `benchmark/` carry no type assertions; `rules/no-as.grit` makes
`biome check` fail on one. Userland code reaches a type by decoding, not by
asserting, and that is the only reading of the library the examples are allowed
to teach. `as const` stays legal — it narrows literals. `src/` and `test/` are
exempt by filename: the combinators' generics need assertions the compiler
cannot be talked out of, and a cast that lives inside the library is a cost the
library already documents, not a habit it exports.

## `VERSION` reads `package.json`

`src/index.ts` imports `../package.json` (with `{ type: "json" }`) and exports
`VERSION = pkg.version`. The literal it replaced had drifted two releases behind
while a smoke test pinned the stale value, so the fix is structural: one source,
no second copy to forget. `resolveJsonModule` is on for `tsc`, and `bun build`
inlines the JSON into the bundle.
