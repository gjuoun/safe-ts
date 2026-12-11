# `/typebox` — `Safe.typebox`

TypeBox adapter. Validation is `Value.Errors`; on a clean result the adapter calls
`Value.Decode`, so transforms are applied. Both calls sit inside the same `Safe.call`.

## Signature

```ts
import type { StaticDecode, TSchema } from "@sinclair/typebox";

const typebox: <S extends TSchema>(schema: S) => (input: unknown) => Safe<StaticDecode<S>, TypeBoxInvalid>;
```

The success type is `StaticDecode<S>`, not `Static<S>`: a schema with `Transform` yields the
decoded type.

## Usage

```ts
import { Runtime } from "@gjuoun/safe-ts";
import { Safe } from "@gjuoun/safe-adapters/typebox";
import { Type } from "@sinclair/typebox";

const User = Safe.typebox(Type.Object({ id: Type.String(), name: Type.String() }));

console.log((await Runtime.run(User({ id: "u-1", name: "Jun" })))._tag);
console.log((await Runtime.run(User({ id: 1 })))._tag);
```

`success` then `fail`.

## Failure

| field | value |
| --- | --- |
| tag key | `TypeBoxInvalid` |
| payload | `{ message: string; raw: readonly ValueError[] }` |
| `raw` | `[...Value.Errors(schema, input)]`, a plain array of `ValueError` |
| `message` | each error as `error.path + ": " + error.message`, joined by `"; "` |

A root-level error (empty path) prints `<input>: <message>`.

```ts
import { Runtime } from "@gjuoun/safe-ts";
import { Safe } from "@gjuoun/safe-adapters/typebox";
import type { ValueError } from "@sinclair/typebox/errors";
import { Type } from "@sinclair/typebox";

const User = Safe.typebox(Type.Object({ id: Type.String() }));
const exit = await Runtime.run(User({ id: 1 }));

if (exit._tag === "fail") {
  const raw: readonly ValueError[] = exit.error.TypeBoxInvalid.raw;
  console.log(raw.map((error) => error.path));
  console.log(exit.error.TypeBoxInvalid.message);
}
```

`message` reads `/id: Expected string` — a JSON Pointer, not a dotted path. That is typebox's
own convention and the adapter keeps it; the other three adapters print `id`.

## Transforms run, and their throw is a defect

`Value.Errors` only validates. When it comes back empty the adapter calls `Value.Decode`, which is
what applies `Transform`. So the success value is the decoded value, and a decode function that
throws is a `die` — it is inside the same `Safe.call` as validation.

```ts
import { Runtime } from "@gjuoun/safe-ts";
import { Safe } from "@gjuoun/safe-adapters/typebox";
import { Type } from "@sinclair/typebox";

const Length = Type.Transform(Type.String())
  .Decode((value: string) => value.length)
  .Encode((value: number) => String(value));

const exit = await Runtime.run(Safe.typebox(Length)("abc"));
if (exit._tag === "success") console.log(exit.value);
```

`3`.

## Broken schemas die at run, not at build

The schema is not inspected when the program is built, only when it runs. A schema typebox cannot
walk is a `die` at run time:

```ts
import { Runtime } from "@gjuoun/safe-ts";
import { Safe } from "@gjuoun/safe-adapters/typebox";
import { Type } from "@sinclair/typebox";

const broken = Type.Unsafe({ "~kind": "Nope" });

console.log(Safe.typebox(broken)(1)._tag);
console.log(Runtime.runSync(Safe.typebox(broken)(1))._tag);
```

`Safe` then `die`.

## Known rough edge

`Value.Errors` reports a missing required property twice — once as `Expected required property`,
once as `Expected string` — so a two-entry `message` from this adapter is expected, not a
duplicate bug.

## Notes

- `Value.Errors` does not stop at the first failure; every violation is reported.
- `additionalProperties: false` in the schema is what rejects unknown keys.
- the adapter reads `schema` at run time, so mutating a schema object between runs changes the
  next run's behaviour.
