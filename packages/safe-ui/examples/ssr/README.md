# safe-ts ui SSR demo

Server-rendered markup hydrated client-side — `@gjuoun/safe-ssr`'s `renderToString` +
`hydrate` over the same component tree as `examples/ui`.

## Build and open

```sh
bun run examples/ssr/build.ts   # renders server-side + bundles the hydrate client
bun run examples/ssr/serve.ts   # static server on :3940, serves the rendered HTML
open http://localhost:3940
```

## Verify headlessly

```sh
bun run ~/.notebook/project/gjuoun/safe-ts/plan/scripts/ssr-smoke.ts
```
