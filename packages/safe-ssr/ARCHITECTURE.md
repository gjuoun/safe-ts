# Architecture — @gjuoun/safe-ssr

Server rendering and hydration for `@gjuoun/safe-ui`. One render path, one bind pass —
no VDOM, no diff, no re-render.

## The two phases

`renderToString` and `hydrate` share one shape: components run once against the string
backend and produce an `SNode` descriptor tree. `renderToString` serializes it;
`hydrate` binds it onto real DOM.

- **Serialize** (`src/render.ts`): `Safe.try` runs `render` under `createStringHost()`,
  drains the per-scope pending set (materialize'd tasks publish settle promises via
  `pendingSet`), wraps the result in the `<!--[-->…<!--]-->` root envelope, serializes.
  Scope closes at flush as a real cancel — armed watches die, nothing may write the
  delivered backend.
- **Bind** (`src/hydrate.ts` + `src/bind.ts`): same render under the string backend,
  then a top-down walk adopts real DOM nodes onto tokens (`token.bound = real`) and
  replays props, listeners, refs and directives onto the adopted element. The mutable
  two-phase host then flips to DOM ops — every post-bind write goes to real nodes.

## The descriptor tree (src/snode.ts)

`SNode`/`SParent`/`SElement`/`SText`/`SComment`/`SFrag` — a linked tree with
splice semantics (fragment insertion expands in place). `bound` is the real-DOM twin
after bind; `parentNode`/`nextSibling`/`data` forward to it, so runtime mutation
code sees a real tree after bind and a token tree before.

## The host contract (safe-ui's side)

`Host` is the render-context boundary: `createElement`/`createText`/`createComment`/
`createFragment` + prop ops `setProp`/`bindListener`/`applyRef`/`applyDirective`.
The renderer never touches `document`. Two backends exist: the DOM host (live) and the
string host (non-live — function props are recorded, never serialized; `use:`/`ref`
are recorded and replayed by `bind`). The prop→attr table is explicit and lives in
`backend.ts`: boolean attrs serialize bare, `value` writes the attribute, `style`
objects serialize to CSS text, everything else falls through to attribute.

## Markers (safe-ui/src/markers.ts)

`<!--[-->…<!--]-->` root; `[c` function-child regions, `[m<slot>` materialize arms
(`p` pending, `k` success, `f` fail, `i` interrupt, `d` die), `[b<n>` branch
keys (-1 = fallback). Markers are emitted unconditionally by both backends — they are
the wire contract, not a flag. `skipToClose` is depth-counted; `readMarker` splits
kind + payload. The grammar is a runtime concern of the renderer, shared by the
serializer and the binder.

## The bind walk

Cursor-based descent (`bind.ts`): element tokens match by tag; comments/text adopt
by nodeType; region opens compare kind — `m` is slot-tolerant (`mp` vs `mk` is the
normal flow), `b<n>` compares the key. A region that can't claim removes the real
range and materializes the token span fresh (per-region rebuild); leaf misses materialize
the token and continue — never a full remount. `materialize` replays listeners/refs/
directives onto fresh nodes too, so rebuilt regions stay wired.

## Async

A `Safe` child (`materialize`) is a `task` that arms on first subscription and
settles via `Runtime.run`. `pendingSet` (a `WeakMap<Scope, Set<Promise>>`, bound by
`render` when `options.pending` is given) collects settle promises; the drain loop
awaits waves until empty — nested spawns drain transitively, inside the `Safe.try`
scope so watchers live through the drain. Sync render leaves pending tasks as `[mp`
fallbacks — the double-fetch on hydrate is the documented v1 tradeoff; a serialized
results registry (Solid's `_$HY.r` shape) is the upgrade path.

## uniqueId

Per-render counter held in a `WeakMap<Scope, number>` — server and client mint
identical ids by identical call order; the module-level counter only serves scopeless
calls.

## Package boundary

`.` = `renderToString`/`renderToStringAsync` + the string backend; `./markers`
re-exports the shared grammar; `./hydrate` = the client entry. Peers:
`@gjuoun/safe-ts` + `@gjuoun/safe-ui`. Zero runtime deps.
