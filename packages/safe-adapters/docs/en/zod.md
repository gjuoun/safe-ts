# `/zod` — `Safe.zod`

Zod adapter. Validation runs through `schema.safeParse`, synchronously, inside one `Safe.call`.

## Signature

```ts
import type { z } from "zod";

const zod: <A>(schema: z.ZodType<A>) => (input: unknown) => Safe<A, ZodInvalid>;
```

- `A` is the schema's output type; it is the success type of the program.
- the returned program takes `unknown` input, not `z.input<T>` — the boundary is untyped by
  definition, and the schema is what narrows it.

## Usage

```ts
import { Runtime } from "@gjuoun/safe-ts";
import { Safe } from "@gjuoun/safe-adapters/zod";
import { z } from "zod";

interface User {
  readonly id: string;
  readonly name: string;
}

const User_ = Safe.zod(z.strictObject({ id: z.string(), name: z.string() }));

console.log((await Runtime.run(User_({ id: "u-1", name: "Jun" })))._tag);
console.log((await Runtime.run(User_({ id: 1 })))._tag);
```

`success` then `fail`.

## Failure

| field | value |
| --- | --- |
| tag key | `ZodInvalid` |
| payload | `{ message: string; raw: z.ZodError }` |
| `raw` | the `ZodError` `safeParse` returned; `.issues` is intact and typed |
| `message` | every issue as `path.join(".") + ": " + issue.message`, joined by `"; "` |

A root-level issue (empty path) prints `<input>: <message>`.

```ts
import { Pipe, Runtime } from "@gjuoun/safe-ts";
import { Safe } from "@gjuoun/safe-adapters/zod";
import { z } from "zod";

const User = Safe.zod(z.strictObject({ id: z.string() }));
const exit = await Runtime.run(User({ id: 1 }));

if (exit._tag === "fail") {
  const raw: z.ZodError = exit.error.ZodInvalid.raw;
  console.log(raw.issues.length);
  console.log(exit.error.ZodInvalid.message);
}
```

`message` for that payload reads `id: Invalid input: expected string, received number` — zod's
own wording, not the adapter's.

## Async is not supported, and says so

The adapter uses the sync entry point only. A schema that needs async — `z.promise`, an async
refinement — makes `safeParse` throw zod's own "use `.parseAsync`" error. That throw is inside
the `Safe.call`, so the run is `die` with zod's exception as the defect: loud, not silently
skipped.

If you need async validation, that is `/valibot` (its `schema.async` is public) or a
`Safe.call` around your own async work.

## Defects

A schema whose parse throws — a bug in a custom validator — is a `die`, not a `ZodInvalid`:

```ts
import { Runtime } from "@gjuoun/safe-ts";
import { Safe } from "@gjuoun/safe-adapters/zod";
import { z } from "zod";

const boom = z.custom<string>(() => {
  throw new Error("library bug");
});

console.log(Runtime.runSync(Safe.zod(boom)("x"))._tag);
```

`die`.

## Typing the program

The core's `Safe` type carries the error parameter; import it from the core, not from this
subpath:

```ts
import { type Safe as SafeType } from "@gjuoun/safe-ts";
import { type ZodInvalid, Safe } from "@gjuoun/safe-adapters/zod";
import { z } from "zod";

interface User {
  readonly id: string;
}

const decode: (input: unknown) => SafeType<User, ZodInvalid> = Safe.zod(
  z.strictObject({ id: z.string() }),
);
```

## Notes

- `z.strictObject` / `.strict()` is what rejects unknown keys; a plain `z.object` strips them
  and the program succeeds. That is zod's semantics and the adapter does not change it.
- transforms and defaults run inside `safeParse`, so the program's success value is the parsed
  output, not the input.
- `safeParse` is called once per run; two runs of the same program validate twice.
