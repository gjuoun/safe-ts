# 7 · Performance, and where this fits

Measured with the harness in `benchmark/` (`bun run bench`): three lanes — **native
JavaScript**, **safe-ts**, and **Effect** — over the same scenarios. Every scenario is
parity-checked first: all three lanes must produce the same value before anything is timed.
Then five trials of 20,000 calls, best of three rounds per trial, ns per call.

`safe÷native` is what the effect system costs on top of hand-written JavaScript.
`safe÷Effect` is the same work through Effect, so lower is better for safe-ts in that column.

| scenario | native | safe-ts | Effect | safe÷native | safe÷Effect | verdict |
|---|---|---|---|---|---|---|
| success | 85 | 437 | 582 | 5.1× | 0.75 | safe-ts wins |
| recover | 94 | 691 | 732 | 7.4× | 0.94 | safe-ts wins |
| earlyExit | 86 | 536 | 496 | 6.2× | 1.08 | noise |
| pure10 | 43 | 402 | 687 | 9.4× | 0.59 | safe-ts wins |
| chain10 | 49 | 771 | 1107 | 15.8× | 0.70 | safe-ts wins |
| chain20 | 46 | 1203 | 1785 | 26.4× | 0.67 | safe-ts wins |
| fusedChain10 | 43 | 511 | 683 | 11.8× | 0.75 | safe-ts wins |
| fusedChain20 | 51 | 897 | 1137 | 17.5× | 0.79 | safe-ts wins |
| thrown | 256 | 924 | 1061 | 3.6× | 0.87 | safe-ts wins |
| asyncInSync | 214 | 700 | 999 | 3.3× | 0.70 | safe-ts wins |
| asyncStep5 | 244 | 1142 | 1653 | 4.7× | 0.69 | safe-ts wins |
| concurrency | 355 | 808 | 1002 | 2.3× | 0.81 | safe-ts wins |
| cleanup | 41 | 414 | 949 | 10.2× | 0.44 | safe-ts wins |
| retryFlaky | 43 | 751 | 3176 | 17.4× | 0.24 | safe-ts wins |
| retry_timeout | 43 | 1260 | 5037 | 29.6× | 0.25 | safe-ts wins |

**safe-ts wins 14, Effect wins 0, one is inside the noise band.**

## What the native column says

The gap to hand-written JavaScript is real and it is the honest number: 2.3× on a fan-out that
is mostly `Promise.all`, 5–15× on the paths that build and run a small program, and ~30× on a
retry loop where the native version is a `for` statement.

That overhead buys three things a bare call cannot express: the error set is in the type, the
cancellation signal reaches every step, and cleanup runs on every exit path. If a call cannot
fail and cannot be cancelled, the native version is the right one — this library is for the
calls where it can.

## The run boundary in isolation

The smallest thing you can measure is one value through the run boundary, no generator, no
fan-out (same machine, five trials, ns per call):

| | native | safe-ts | Effect |
|---|---|---|---|
| build + run a thunk | 3 | 6 | 8 |
| run a prebuilt pure value | 1 | 10 | 10 |
| build + run a failing thunk | 137 | 236 | 300 |

The throw row is where the engine, not the library, sets the price: any `throw` costs about
140–200 ns before the runtime does anything, so both systems land near the floor and the ratio
between them cannot move much.

## Import cost and install size

| | safe-ts | Effect |
|---|---|---|
| cold import | 2.7 ms | 66 ms |
| install | 104 KB source, 0 dependencies | 62 MB |
| typecheck of one program | 65 ms | 87 ms |

## When to reach for it

- A service or a script where "which error can this produce" matters and the
  answer should be in the type.
- Code that has to be read by someone — or by an agent — months later.
- You want cancellation, backpressure and cleanup without adopting a runtime.

## When not to

- You need fibers, structured concurrency at scale, streams, schemas or tracing —
  that is Effect, and it is worth its weight there.
- The program is three lines and cannot fail: a plain `try`/`catch` is honest.

## What is deliberately out

`fork`/`join`, priorities, a yield policy: each needs a scheduling loop the library
does not own. The JS engine schedules; we describe work and classify how it stopped.
