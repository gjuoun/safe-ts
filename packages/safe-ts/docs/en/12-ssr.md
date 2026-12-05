# 12 · Server rendering and hydration

`@gjuoun/safe-ssr` renders the same component tree to HTML on the server and binds it
back to life on the client. One render path, one bind pass — no VDOM, no diff, no
component re-runs.

## The shape

```ts
import { hydrate } from "@gjuoun/safe-ssr/hydrate";
import { renderToString, renderToStringAsync } from "@gjuoun/safe-ssr";
```

`renderToString(input)` runs the component under the string backend, drains pending
`task`s inside the render scope, and returns `{ html }`. The output carries comment
markers — `<!--[-->…<!--]-->` at the root, `[c` for dynamic text regions,
`[m<slot>` around component arms, `[b<n>` on branches — the contract `hydrate`
consumes.

On the client, `hydrate(input, target)` runs the same component against a descriptor
backend, then walks the descriptor top-down and adopts the server nodes — the element
is claimed, its attributes patched, listeners/refs/directives replayed — and flips to
real DOM ops for every write after that. A region that can't claim rebuilds just that
region; the whole page never remounts unless the root breaks.

## Async children

`Safe.component` children materialize lazily — a pending `task` renders `onSuspense`
on the server, marked `[mp` so hydrate knows the region is provisional. Sync
`renderToString` leaves the fallback and lets the client re-fetch (the documented
double-fetch tradeoff); `renderToStringAsync` drains every pending task inside the
render scope first and emits the settled arm (`[mk`).

## What the server skips

`use:` directives, `ref`s, and event listeners don't serialize — they record onto
the descriptor and `bind` replays them on the adopted element. Function-valued props
never appear in the output (no `onclick="…"`, ever).
