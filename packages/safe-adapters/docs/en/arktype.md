# `/arktype` — `Safe.arktype`

Arktype adapter. The schema is a callable; the adapter calls it and reads the result — an
`ArkErrors` instance means failure, anything else is the decoded value. The whole call sits
inside one `Safe.call`.

## Signature

```ts
import { type as ark } from "arktype";

export type ArkParse<A> = (input: unknown) => A | InstanceType<typeof ark.errors>;

const arktype: <A>(schema: ArkParse<A>) => (input: unknown) => Safe<A, ArkInvalid>;
```

`ArkParse<A>` is exported, so a hand-written wrapper — a counting schema, a schema that logs —
can be typed without re-declaring the shape.

## Usage

```ts
import { Runtime } from "@gjuoun/safe-ts";
import { Safe } from "@gjuoun/safe-adapters/arktype";
import { type } from "arktype";

const User = Safe.arktype(type({ id: "string", name: "string" }));

console.log((await Runtime.run(User({ id: "u-1", name: "Jun" })))._tag);
console.log((await Runtime.run(User({ id: 1 })))._tag);
```

`success` then `fail`.

## Failure

| field | value |
| --- | --- |
| tag key | `ArkInvalid` |
| payload | `{ message: string; raw: InstanceType<typeof ark.errors> }` |
| `raw` | the `ArkErrors` instance, iterable; each entry has `.path` (array) and `.message` |
| `message` | each error as `path.join(".") + ": " + error.message`, joined by `"; "` |

A root-level error (empty path) prints `<input>: <message>`.

```ts
import { Runtime } from "@gjuoun/safe-ts";
import { Safe } from "@gjuoun/safe-adapters/arktype";
import { type as ark } from "arktype";

const User = Safe.arktype(ark({ id: "string" }));
const exit = await Runtime.run(User({ id: 1 }));

if (exit._tag === "fail") {
  const raw: InstanceType<typeof ark.errors> = exit.error.ArkInvalid.raw;
  console.log([...raw].map((error) => error.path.join(".")));
  console.log(exit.error.ArkInvalid.message);
}
```

`message` reads `id: must be a string` — arktype's wording.

## Pass the type argument when you want an interface

Arktype's return type is a distill union, so the success type inferred from the schema alone is
arktype's own shape, not your interface. Name the type at the call site:

```ts
import { type Safe as SafeType } from "@gjuoun/safe-ts";
import { type ArkInvalid, Safe } from "@gjuoun/safe-adapters/arktype";
import { type } from "arktype";

interface User {
  readonly id: string;
  readonly name: string;
}

const decode: (input: unknown) => SafeType<User, ArkInvalid> = Safe.arktype<User>(
  type({ id: "string", name: "string" }),
);
```

Without the explicit argument the program still runs and still fails with `ArkInvalid`; only the
static type is arktype's inferred one.

## Defects

A schema that throws is a `die`:

```ts
import { Runtime } from "@gjuoun/safe-ts";
import { type ArkParse, Safe } from "@gjuoun/safe-adapters/arktype";

const boom: ArkParse<string> = () => {
  throw new Error("library bug");
};

console.log(Runtime.runSync(Safe.arktype(boom)("x"))._tag);
```

`die`.

## Notes

- the adapter discriminates on `instanceof ark.errors`, so an arktype schema is required; a
  function that returns a value-shaped error object is not treated as a failure.
- arktype narrows and morphs inside the call, so a morphing schema's success value is the morphed
  output.
- arktype reports a single error object for a whole payload when the root shape mismatches; that
  is why a root-level `message` starts with `<input>`.
