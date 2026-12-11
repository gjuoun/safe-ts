# safe-adapters — reference

Four subpaths, one adapter per validator, all built on the same private helper and the same
contract with `@gjuoun/safe-ts`. This page is the shared contract; each adapter has its own
reference for the details that are genuinely its own.

- [`/zod`](./zod.md) — `Safe.zod(schema)`, tag `ZodInvalid`
- [`/valibot`](./valibot.md) — `Safe.valibot(schema)`, tag `ValibotInvalid`
- [`/arktype`](./arktype.md) — `Safe.arktype(schema)`, tag `ArkInvalid`
- [`/typebox`](./typebox.md) — `Safe.typebox(schema)`, tag `TypeBoxInvalid`

## Install

```sh
bun add @gjuoun/safe-adapters zod
```

`@gjuoun/safe-ts` is a required peer; each validator is an optional peer. Nothing is installed
transitively — you install the validator you actually use, and the other three never enter your
tree.

## One subpath per validator

```ts
import { Safe } from "@gjuoun/safe-adapters/zod";

const User = Safe.zod(UserSchema);
```

There is no root subpath and no shared `Issue` type. A package-level view across four libraries
would have to pick one library's shape and lose the other three; this package does not ship one.

## Activation, not construction

Each subpath augments the core's `SafeStatics` seam with its lib-named factory and runs
`Object.assign(CoreSafe, { <lib> })` in module body. So:

```ts
import { Safe as CoreSafe } from "@gjuoun/safe-ts";
import { Safe } from "@gjuoun/safe-adapters/zod";

console.log(Safe === CoreSafe);
```

`true`. Importing a subpath is pure activation on the one core object — it is not a second
`Safe`, and there is no instance-identity problem between core and adapter. Two subpaths in one
program compose for free: both factories land on the same object, both typed.

The discipline that follows: import adapter subpaths at the app entry and in test setup, not
lazily deep inside the tree. The package declares `sideEffects: true` so a bundler cannot drop
the activation.

## Lazy: a schema is a builder

Calling a factory builds a `Safe` program. The validator does not run there. It runs when
`Runtime.run` / `Runtime.runSync` drives the program, once per run.

```ts
import { Runtime } from "@gjuoun/safe-ts";
import { Safe } from "@gjuoun/safe-adapters/zod";
import { z } from "zod";

const User = Safe.zod(z.strictObject({ id: z.string() }));
const pending = User({ id: "u-1" });

console.log(pending._tag);
console.log((await Runtime.run(pending))._tag);
```

A built program is a plain `Safe`, so it composes with the core: `map`, `flatMap`,
`Pipe.catchTag`, `Safe.all`, `Safe.try`.

## Two outcomes: `fail` and `die`

The library's whole call — validation *and* whatever it returns — runs inside one
`Safe.call(fn)` with no error mapper:

- the library **returns** a failure → `fail` with the adapter's `<Library>Invalid` tag
- the library **throws** (or rejects) → `die`, carrying the library's own exception

That split is the contract. A payload the schema rejects is recoverable data; a validator that
crashes is a defect in the program. The adapter never converts one into the other.

## `raw` is the library's own object

Every tag payload is `{ message, raw }`. `raw` is the library's own value, untouched and still
typed at the call site: `z.ZodError`, `readonly BaseIssue<unknown>[]`, the `ArkErrors`
instance, `readonly ValueError[]`. Read the library's own issue list through it.

`message` is a one-line summary built from those issues in that library's own path convention.
Consistency between adapters is not a goal; fidelity to each library is. `/typebox` prints JSON
Pointers (`/products/2/price`) where the other three print dotted paths
(`products.2.price`). A caller that wants one unified shape writes it in the application layer.

## Recovering a failure

```ts
import { Errors, Pipe, Runtime, Safe } from "@gjuoun/safe-ts";
import { Safe as ZodSafe } from "@gjuoun/safe-adapters/zod";
import { z } from "zod";

const User = ZodSafe.zod(z.strictObject({ id: z.string() }));
const exit = await Runtime.run(User({}));

if (exit._tag === "fail") console.log(Errors.render(exit.error));

const recovered = await Runtime.run(
  Pipe.catchTag("ZodInvalid", (payload) => Safe.ok(payload.message))(User({})),
);
```

Each tag key names its library, so a failure from one validator is never mistaken for another's.

## Tests

`packages/safe-adapters/test/surface.test.ts` holds the contract above as executable claims:
zero validator calls at construction and one at the run, tag-key exclusivity, `raw` type
fidelity, `message` path format, `die` for a throwing schema, and `Safe === CoreSafe`.
