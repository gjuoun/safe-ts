# mock-api

The board API `apps/dsh-safe-demo` talks to, statically trimmed from the `safe-hono` template:
one assembly point (`bootstrap()`), one `createApp()` factory, `Safe`-returning services, and
`HttpFailure` as the only failure envelope. No database, no auth, no jobs.

```sh
bun install
bun run dev      # http://127.0.0.1:8788
bun run check    # tsc --noEmit + bun test
```

The board document is one object, `data.version` is bumped on every write, and `If-Match`
decides the answer:

```
POST /objects          -> 201 { id, name, data: { currency, version, products } }
GET  /objects/{id}     -> 200 board | 404 OBJECT_NOT_FOUND
PUT  /objects/{id}     -> 200 board
                         409 PRECONDITION_FAILED   (If-Match does not match)
                         428 PRECONDITION_REQUIRED (no If-Match)
                         404 OBJECT_NOT_FOUND
```

Successes answer the raw board document; failures answer the `{ success: false, error: { code,
message, details } }` envelope. The in-memory shop is the demo's own
`../dsh-safe-demo/src/query/catalog/fake-shop.ts`, so the board a test stubs, the board the
memory adapter holds and the board this server serves are one implementation.