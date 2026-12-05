# safe-ts

[![npm version](https://img.shields.io/npm/v/@gjuoun/safe-ts.svg)](https://www.npmjs.com/package/@gjuoun/safe-ts)

Typed errors and cancellable effects for TypeScript — without a fiber runtime.

📖 [Docs](./docs/README.md) — [English](./docs/en/README.md) · [中文](./docs/zh/README.md) ·
[examples](./examples) · [benchmark](./benchmark)

## Install

```sh
npm install @gjuoun/safe-ts   # Node ≥ 20.3
bun add @gjuoun/safe-ts       # Bun
```

<details>
<summary><h3>Quick start</h3></summary>

```ts
import { Errors, Runtime, Safe } from "@gjuoun/safe-ts";

const userError = Errors.define({
  not_found: (id: string) => ({ message: `no user ${id}`, id }),
});

class UserRepo {
  constructor(private readonly rows: Record<string, { id: string; name: string }>) {}
  find(id: string) {
    return this.rows[id];
  }
}

const repo = new UserRepo({ u1: { id: "u1", name: "ada" } });

const getUser = (id: string) =>
  Safe.try(function* () {
    const user = repo.find(id);
    if (!user) return yield* Safe.err(userError.not_found(id));
    return user;
  });

await Runtime.run(getUser("u1"));
// { _tag: "success", value: { id: "u1", name: "ada" } }
```

- **`Safe<A, E>`** — a lazy description of work: what it succeeds with, what it can
  fail with. Nothing else to thread — dependencies are constructor arguments, so a
  missing one is a compile error at the call site.
- **`Safe.call(fn, mapErr?)`** — the only boundary. Declare a mapper and a throw becomes
  `fail(mapErr(thrown))`; omit it and the throw is a `die` — a defect, never something
  you declared.
- **`Outcome`** — flat, four arms: `success`, `fail`, `die`, `interrupt`. `run` never
  throws and never rejects.
- **`Safe.defer`** — one cleanup primitive: `defer(fn)` registers a finalizer on the
  enclosing `Safe.try` scope; `defer(acquire, release)` runs acquire uninterruptibly
  and pairs the resource atomically. `Pipe.defer` is the per-Safe twin.
- **Cancellation, `timeout`, `retry`, `all`, `race`, `forEach`** — built from
  `exec` plus a signal, a timer or a batch. No fiber, no scheduler loop.

</details>

## Signal and UI layer

The same `Safe` drives a reactive layer and a minimal DOM renderer: `signal`/
`computed`/`task`/`watch` for the dependency graph, `render`/`materialize`/
`Safe.component` for the tree. No VDOM, components run once, dynamic slots
take accessors; `fail` is a required mount-point slot whenever `E` is not
`never`, and `die` is contained and reported at the same boundary. See
[examples/ui](./examples/ui) and [ARCHITECTURE.md](./ARCHITECTURE.md).

```ts
import { signal, watch } from "@gjuoun/safe-ts";

const count = signal(0);
const unsub = watch(() => count() * 2, (value) => console.log(value));
count(5);
unsub();
```

The UI surface ships as its own package, `@gjuoun/safe-ui`, which peers on this one so a single `Safe` exists per process. `Safe.component` appears in the type system only once `@gjuoun/safe-ui` is imported.
## Measured

Fourteen timed scenarios, both libraries building the program per call, five trials, a
win only when the min–max ranges do not overlap (`bun run bench`, ns/call). Both lanes
run the same user bodies, and every sync-only scenario goes through its library's sync
entry (`Runtime.runSync` against `Effect.runSyncExit`) so the numbers measure the
libraries rather than the entry point:

| scenario | safe-ts | Effect | ratio | verdict |
|---|---|---|---|---|
| success | 486 | 684 | 0.71 | safe-ts wins |
| recover | 823 | 907 | 0.91 | noise |
| earlyExit | 496 | 593 | 0.84 | noise |
| pure10 | 562 | 820 | 0.69 | safe-ts wins |
| chain10 | 995 | 1173 | 0.85 | safe-ts wins |
| chain20 | 1636 | 1906 | 0.86 | safe-ts wins |
| fusedChain10 | 666 | 743 | 0.90 | safe-ts wins |
| fusedChain20 | 1207 | 1295 | 0.93 | noise |
| thrown | 1068 | 1170 | 0.91 | noise |
| asyncInSync | 925 | 1053 | 0.88 | safe-ts wins |
| asyncStep5 | 1383 | 1758 | 0.79 | safe-ts wins |
| concurrency | 919 | 1187 | 0.77 | safe-ts wins |
| cleanup | 455 | 985 | 0.46 | safe-ts wins |
| retryFlaky | 693 | 3389 | 0.20 | safe-ts wins |
| retry_timeout | 1319 | 5291 | 0.25 | safe-ts wins |

`timeoutBound` and `delayWait` are skipped — they sleep on a real timer, so the wall
clock measures the sleep, not the library. No scenario loses: safe-ts is 10–15% ahead on
generator pipelines (`Safe.try` costs ~59 ns per step, which both sides pay in some
form), 20–35% ahead on fixed costs and fan-out, and 2–5× ahead where the work is retry
or cleanup machinery. Ratios are medians from a single run; treat a 0.05 move between
runs as machine noise. Cold import 13 ms against Effect's 76 ms; 60 KB of source with no
runtime dependencies.## License

MIT