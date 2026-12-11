# `/valibot` — `Safe.valibot`

Valibot adapter. Sync schemas go through `v.safeParse`, async ones through `v.safeParseAsync`,
both inside one `Safe.call`. This is the only adapter that can hand you an async program.

## Signature

```ts
import type * as v from "valibot";

const valibot: <A>(
  schema: v.GenericSchema<unknown, A> | v.GenericSchemaAsync<unknown, A>,
) => (input: unknown) => Safe<A, ValibotInvalid>;
```

`A` is the schema's output type. Input is `unknown`; valibot's own `v.InferInput` is not part of
this boundary.

## Usage

```ts
import { Runtime } from "@gjuoun/safe-ts";
import { Safe } from "@gjuoun/safe-adapters/valibot";
import * as v from "valibot";

const User = Safe.valibot(v.object({ id: v.string(), name: v.string() }));

console.log((await Runtime.run(User({ id: "u-1", name: "Jun" })))._tag);
console.log((await Runtime.run(User({ id: 1 })))._tag);
```

`success` then `fail`.

## Failure

| field | value |
| --- | --- |
| tag key | `ValibotInvalid` |
| payload | `{ message: string; raw: readonly v.BaseIssue<unknown>[] }` |
| `raw` | the `issues` array from `safeParse` / `safeParseAsync`, untouched |
| `message` | each issue as `path.map(p => p.key).join(".") + ": " + issue.message`, joined by `"; "` |

A root-level issue (empty path) prints `<input>: <message>`.

```ts
import { Runtime } from "@gjuoun/safe-ts";
import { Safe } from "@gjuoun/safe-adapters/valibot";
import * as v from "valibot";

const User = Safe.valibot(v.object({ id: v.string() }));
const exit = await Runtime.run(User({ id: 1 }));

if (exit._tag === "fail") {
  const raw: readonly v.BaseIssue<unknown>[] = exit.error.ValibotInvalid.raw;
  console.log(raw.length, exit.error.ValibotInvalid.message);
}
```

`message` reads `id: Invalid type: Expected string, received number` — valibot's wording.

## Async schemas

`schema.async` is a public flag on valibot schemas, so the adapter can choose the entry point
without guessing. An async schema makes the program async: `Runtime.run` awaits it,
`Runtime.runSync` throws `went async`. Nothing is silently skipped, and an async check is never
skipped by taking the sync path.

```ts
import { Runtime } from "@gjuoun/safe-ts";
import { Safe } from "@gjuoun/safe-adapters/valibot";
import * as v from "valibot";

const schema = v.pipeAsync(
  v.string(),
  v.checkAsync(async (value) => value.length > 0),
);

const exit = await Runtime.run(Safe.valibot(schema)("x"));
console.log(exit._tag);
```

Under `runSync` the same program throws instead of returning an exit — the program is async and
`runSync` cannot drive it.

## Defects

A check that throws is a `die`, not a `ValibotInvalid`:

```ts
import { Runtime } from "@gjuoun/safe-ts";
import { Safe } from "@gjuoun/safe-adapters/valibot";
import * as v from "valibot";

const boom = v.pipe(
  v.string(),
  v.check(() => {
    throw new Error("library bug");
  }),
);

console.log(Runtime.runSync(Safe.valibot(boom)("x"))._tag);
```

`die`.

## Typing the program

```ts
import { type Safe as SafeType } from "@gjuoun/safe-ts";
import { type ValibotInvalid, Safe } from "@gjuoun/safe-adapters/valibot";
import * as v from "valibot";

interface User {
  readonly id: string;
}

const decode: (input: unknown) => SafeType<User, ValibotInvalid> = Safe.valibot(
  v.object({ id: v.string() }),
);
```

## Notes

- `v.object` drops unknown keys rather than rejecting them; use `v.strictObject` to reject.
- pipes run inside `safeParse`, so transforms and defaults are part of the success value.
- an async schema's program is async even if the async check ends up passing — `runSync` will
  still throw.
