# safe-ui benchmarks

Comparative lanes against React and Solid. Not part of the published package.

## Lanes

```sh
# reactivity: pull / push / fanout / batch (env: TRIALS, N)
# --conditions=browser selects the browser build of solid-js (its server
# build stubs effects, which silently invalidates the solid lanes)
bun --conditions=browser reactivity.ts

# SSR renderToString, 1000-row table (safe-ssr runtime path)
bun ssr.ts

# SSR through the compiled jsx template plugin (see below)
bun build-compiled.ts ./ssr.ts /tmp/ssr-compiled.mjs bun
bun /tmp/ssr-compiled.mjs

# DOM mount/update on happy-dom (browser build of solid-js required)
bun --conditions=browser dom.ts
```

The solid SSR lane uses `table-solid.compiled.mjs`, the output of the Solid
compiler for the same table markup; the safe-ui lanes call `jsx()` manually.

## jsx template plugin

`jsx-tpl-plugin.ts` is a Bun plugin that rewrites static `jsx()` calls into
`__jsxTpl()` template calls: fully static subtrees become template strings
with expression holes, nested static elements are flattened at build time,
and anything dynamic (function children are holes; dynamic props, spreads,
and void elements with children) falls back to the plain `jsx()` path.

At runtime `__jsxTpl` dispatches on the bound host: the server string host
concatenates the template into a raw-text node (the SSR fast path), while a
live DOM host builds the element through the normal insertion path. The
plugin injects `import { __jsxTpl } from "@gjuoun/safe-ui/jsx-runtime"` by
default; use `createJsxTplPlugin(specifier)` when the runtime module must
resolve differently.
