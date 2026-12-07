# @gjuoun/safe-nsh

The NSH binding of [`@gjuoun/safe-ts`](https://github.com/gjuoun/safe-ts): a `Mount` painted as a
host signal, and the three exports a screen needs.

**Not published.** The `nsh` host is not an npm package — its declarations are generated into each
app's `.nsh/types` — so this package ships source and is consumed from the app that already has
those types. `apps/dsh-safe-demo` is that app today.

## What it gives you

| | |
|---|---|
| `useSafe({ fn, onSettle?, auto? })` | a `Mount` as a `signal`, subscribed for the component's lifetime; `auto` (default off) re-runs when `fn`'s inputs change; `onSettle` is the continuation — never read the mount synchronously after `run()` |
| `checkState(mount)` | the four states a field paints: `initial` · `pending` · `ok` · `error` |

The runner is `{ get(), pending(), error(), run() }` — one shape whether `fn` is a field
validator or a `Safe.try` generator.

```ts
const save = useSafe({
	fn: () =>
		S.try(function* () {
			// validation and the write, each step `yield*`
		}),
	onSettle: (mount) => {
		if (mount._tag === "success") nav.back();
	},
});
```

## The host contract

`signal`, `effect` and `cleanup` come from `nsh`, the app's own runtime. Nothing in the public
types mentions a host type — only `Safe` and `Mount` — so a consumer's declarations stay
resolvable without an `nsh` package to point at.

## How it is consumed

Source, not `dist`: `main`/`types`/`exports` all point at `./src/index.ts`. The app's `nsh check`
typechecks it with its real `nsh` types, and its bundler compiles it with the app.

```sh
bun run check   # typechecks src against ../dsh-safe-demo/.nsh/types when that app is present
```

Without an NSH app beside it (CI), the check prints `skipped` — there is nothing to check against.

## Precedent

The bridge used to live in `apps/dsh-safe-demo/src/lib/safe.tsx`; it moved here when a second
consumer appeared.
