# safe-ts ui demo

Signal layer + minimal DOM rendering, end to end: `signal`/`computed`/`task`
drive a real DOM tree through `Safe.component` components, `materialize`
mount arms, and `render`.

The step-by-step walkthrough lives in the docs:
[English](../../docs/en/11-getting-started-ui.md) ·
[中文](../../docs/zh/11-getting-started-ui.md).

## Build and open

```sh
bun build examples/ui/app.tsx --outdir examples/ui/dist --target browser
open examples/ui/index.html
```

## Verify headlessly

```sh
bun run ~/.notebook/project/gjuoun/safe-ts/plan/scripts/verify-ui-mount.ts
```

The demo mounts two isolated counters, a user panel driven by a
`task` that refetches when `userId` changes, and a failing component
handled by its mount-point `onSuspense`/`onFail` slots.
