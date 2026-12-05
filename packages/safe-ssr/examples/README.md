# safe-ts ui SSR demo

Server-rendered markup hydrated client-side — `@gjuoun/safe-ssr`'s `renderToString` +
`hydrate` over the same component tree as `examples/ui`.

Mutations go to `https://jsonplaceholder.typicode.com` — add is `POST /todos`, edit and
toggle are `PUT /todos/:id`, remove is `DELETE /todos/:id`. Each update is optimistic: the
UI applies it immediately and shows `data-mutation-error` plus a revert if the request
fails. JSONPlaceholder persists nothing, so writes succeed but a reload re-fetches the
seeded list.

## Build and open

```sh
bun run examples/build.ts   # renders server-side + bundles the hydrate client
bun run examples/serve.ts   # static server on :3940, serves the rendered HTML
open http://localhost:3940
```

## Verify headlessly

```sh
bun test examples/todo.test.ts
```