# @gjuoun/safe-decode

**Private.** Not published yet.

Boundary decoders for `@gjuoun/safe-ts`: four optional validators, each merged into the same lazy
`Safe` surface. A schema becomes a builder — constructing it does nothing, the validator runs when
the program is run.

## The surface

```ts
import { Runtime } from "@gjuoun/safe-ts";
import { Safe } from "@gjuoun/safe-decode/zod";

const User = Safe.zod(UserSchema);
const user = User(payload);

Runtime.run(user);
```

Each validator is its own subpath, so installing this package never pulls in a validator you do not
use. Every validator is a peer dependency marked optional in `package.json`.

| subpath | call | tag key | `raw` | message path source |
| --- | --- | --- | --- | --- |
| `/zod` | `Safe.zod(schema)` | `ZodInvalid` | `ZodError`, with `.issues` | `issue.path.join(".")` |
| `/valibot` | `Safe.valibot(schema)` | `ValibotInvalid` | `readonly BaseIssue<unknown>[]` | `issue.path` keys joined by `.` |
| `/arktype` | `Safe.arktype(schema)` | `ArkInvalid` | the `ArkErrors` instance, iterable | `error.path.join(".")` |
| `/typebox` | `Safe.typebox(schema)` | `TypeBoxInvalid` | `readonly ValueError[]` | `error.path` as typebox reports it, a JSON Pointer |

Importing two subpaths in one program means importing their `Safe` consts under two names, and those
two names are the *same* object — the core's `Safe` itself. Each subpath's `declare module
"@gjuoun/safe-ts"` merges its member into `SafeStatics` for the type, and `Object.assign(CoreSafe, { … })`
returns the core object for the value, so `Safe === CoreSafe`, every core static is an own property of
the object a caller holds, and destructuring agrees with spreading.

An interface augmentation is program-wide: a program that imports a subpath sees that member on the
core import too, and loading one subpath does change the object the other sees. That is the same
progressive type merge `safe-ui` performs, not a wrapper around it.

There is no root subpath and no shared type: a package-level `Issue`, `Invalid` or `Decode` would be a
cross-library view, and this package does not ship one.

## Lazy by construction

`Safe.zod(UserSchema)` only builds a program. Nothing is parsed there — the validator's non-throwing
entry point runs inside that program, so a decode executes when `Runtime.run` / `Runtime.runSync`
drives it, once per run. The same holds for the other three subpaths, and the tests count the calls
to prove it: zero at construction, one at the run.

A built program is a plain `Safe`, so it composes with everything else in the core — `map`,
`flatMap`, `Pipe.catchTag`, `Safe.all`, `Safe.try`.

## A library bug is a `die`, not a tag

The non-throwing entry point (`schema.safeParse`, `v.safeParse`, the arktype schema call,
`Value.Errors`) is invoked inside `Safe.call(fn)` with no error mapper. A thrown exception therefore
stays a defect: the run is `die` and the library's own exception is the defect. Only a *returned*
validation failure becomes a `<Library>Invalid` from the flatMap that reads it.

That split is the point. An input the schema rejects is `fail` with a tag you can recover from; a
crashed or broken validator is `die`, which tells you the program is wrong instead of telling the
caller their payload is invalid.

## The type alias ships with the const

Every subpath also exports `Safe<A, E>`, the core's own type under the same name as the const, so one
import gives a caller both halves:

```ts
import { Safe, type ZodInvalid } from "@gjuoun/safe-decode/zod";

const User = Safe.zod(UserSchema);

const decode: (input: unknown) => Safe<User, ZodInvalid> = User;
```

It names the core's `Safe` — the alias is not a view, and it costs no runtime bytes.

## Nothing is normalized — read `raw`

Each subpath mints `<Library>Invalid` through `Errors.define`, so the tag *key* names the library.
`error.ZodInvalid` is the payload and `Pipe.catchTag("ZodInvalid", …)` recovers it; a failure from one
validator is never mistaken for another's.

The payload is `{ message, raw }`. `raw` is the library's own object, untouched and still typed, so
the library's own issue list is one field access away. `message` is a one-line summary composed from
that library's own issues in that library's own path convention — each subpath carries its own small
`messageOf`, because a shared one would be the cross-library view this package refuses to ship.

Paths differ between libraries on purpose: consistency between them is not a goal, fidelity to each
library is. `typebox` therefore prints `/products/2/price` where the other three print
`products.2.price`. A caller that wants one unified shape writes it in the application layer, where
the requirement actually lives.

`message` is also what makes a failure readable: `Errors.render` prints it under the tag instead of
stopping there.

```ts
error: ZodInvalid

id: Invalid input: expected string, received number; name: Invalid input: expected string, received undefined
```

## Known rough edges

- `Value.Errors` reports a missing property twice — once as `Expected required property`, once as
  `Expected string` — so a two-entry `message` from `/typebox` is expected.
- `arktype` needs the type argument at the call site for a `Safe` you want typed against a TS
  interface — `Safe.arktype<User>(schema)` — because its return type is a distill union.
- `/typebox` prints JSON Pointers (`/id`) where the others print dotted paths (`id`).