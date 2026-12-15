# 10 · UI 层报告

`feat/ui-signal` 分支落了什么：一个纯 signal 响应式层，加一个最小 DOM 渲染层，五门全绿。本章报告 API 面、语义、证据与边界；语义背后的设计笔记在
[ARCHITECTURE.md](../../../safe-ui/ARCHITECTURE.md)，上手走查在
[11-getting-started-ui.md](./11-getting-started-ui.md)。

## 建了什么

**`packages/safe-ui/src/signal.ts` —— 响应式层**（约 430 行，无 fiber）：

| 导出 | 职责 |
|---|---|
| `signal(v)` | 双调用状态：`s()` 读、`s(v)` 写；`peek()` 与 `subscribe(cb)` 是宿主协议口 |
| `computed(fn)` | 惰性派生值；读取经 observer 栈跟踪，按需重算 |
| `task(fn)` | 把一段 `Safe` 挂进图成为 `Mount<A, E>`；`task.call(args)` 是命令式入口 |
| `watch(fn, cb)` | 唯一的手动端点：追踪式订阅，立即触发一次，之后随值变 |
| `batch(fn)` / `untrack(fn)` | 合并 flush / 不注册的读取 |
| `Mount<A, E>` | `initial \| pending(previous?) \| Outcome<A, E>` —— task 的状态空间 |

**`packages/safe-ui/src/` —— 渲染层**（无 VDOM，组件只跑一次）：

| 模块 | 职责 |
|---|---|
| `insert.ts` | `insert(parent, child, marker?)` —— 唯一的绑定原语；`materialize(safe, slots)` —— Safe → 活区域 |
| `props.ts` | `setProp` —— 响应式 class/属性 prop，`on*` 事件监听，`ref` 回调/盒子；`splitProps` rest-props 工具 |
| `component.ts` | `Safe.component(fn)` —— generator 体 → `Safe<Node, E>`，每实例一个 scope |
| `defer.ts` | ambient scope 栈、`defer`、缺陷上报链 |
| `render.ts` | `render(input, { onDefect? })` —— 整棵树的 root scope |
| `jsx-runtime.ts` | `jsx`/`jsxs`/`jsxDEV`/`Fragment` + 供 `tsc` 使用的 `JSX` 命名空间 |
| `list.ts` | `mapArray(list, mapFn)` —— 引用为键的 diff、每项一个 scope、活索引；`<For>` 是它的薄包装 |
| `context.ts` | `provide`/`use` —— 沿 ambient scope 链的 context；`contextKey<T>()` |
| `control.ts` | `Show`/`Switch`/`Match` —— 分支惰性的条件渲染，返回 accessor |
| `index.ts` | `@gjuoun/safe-ui` 门面：核心 `Safe` 扩展 `component`，并导出 signal 层 |

## 语义速览

**惰性图，不是调度器。** 读取注册到 observer 栈；写入把下游 computed
标脏、把活着的 watcher 入队。watcher 运行时的读取按需拉取，因此每个
observer 看到的都是写入后的终态 —— diamond 依赖一次 flush 每个 observer
只通知一次，循环依赖读时抛错。留在脏状态又无人订阅的 computed 会在
flush 末被清出依赖源：没人读就是没人要。task 的激活与释放都推迟到
微任务，observer 重跑不会观察到自己的抖动。

```ts
import { computed, signal, watch } from "@gjuoun/safe-ui";

const count = signal(1);
const double = computed(() => count() * 2);
const seen: number[] = [];
const unsub = watch(() => double(), (value) => seen.push(value));
count(2);
unsub();
```

**ambient scope 栈。** `render` 压入 run 的 root scope；`materialize` 在每个
组件的同步体周围压入新 scope。所有注册动作 —— `defer`、`insert` 的
watch、事件监听、`ref` 回调 —— 落在栈顶，于是级联退订：abort 这个 run，整棵树的
订阅、task 与 DOM 卸载一起触发。栈只在同步区间成立；async `yield*`
恢复之后注册会抛错。

**Mount 就是 Outcome 的四臂。** `task` 用自己的 controller 跑 `Safe`：
第一个被跟踪的读取者起跑，最后一个退订者 abort，依赖变化 abort 旧
run 起新 run（interrupt 结果被丢弃 —— 竞态天然安全），`pending` 携带
上次落定的结果，UI 不必闪回 loading。

```ts
import { Safe } from "@gjuoun/safe-ts";
import { type Mount, task } from "@gjuoun/safe-ui";

const user = task(() => Safe.ok("ada"));
const mount: Mount<string, never> = user.peek();
```

**挂载点槽位。** `materialize` 把臂映射到槽：`initial`/`pending` → 可选
的 `onSuspense`，`success` → 值本身，`fail` → `onFail` —— 只要 `E` 不是
`never`，类型要求必填：先消掉 `E`（`catchTag`）或者给槽 —— `die` →
`reportDefect`（`render` 的 `onDefect` 处理器，缺省 `console.error`）加
可选的 `onDie` 或空节点。收容只发生在这条边界：业务层 `Safe.try` 体的
die 语义不变。运行期 fail 没给 `onFail`（绕过类型调用）时，上报并渲染
空节点，绝不抛出 —— 异步落定不会变成未处理的 rejection。

**`defer` 三层归属，一个语义。** generator 体内（`Safe.try`、
`Safe.component`）：`yield* Safe.defer(fn)`。普通函数组件或渲染过程中：
`defer(fn)` —— ambient，注册到最近的组件 scope。任何 owner 之外：自己
保管退订函数。从头到尾同一条规则：清理跟 scope 同寿。

## 门禁证据

| 门 | 证据 |
|---|---|
| 测试 | 172 过 0 挂（`bun test`）：第一轮新增 38 个，第二轮再增 13 个（list diff、context、control flow、splitProps） |
| guardrail | `bun run check` → `guardrail: all gates green`（typecheck → biome → no-comments → test → docs:check） |
| 构建 | `bun run build` → `dist/index.js`、`dist/ui.js` 及两份 `.d.ts` |
| 挂载 | 浏览器 bundle 上的 `verify-ui-mount.ts`：mount ok、click ok（`0 ×2 = 0 → 1 ×2 = 2`）、task ok（`loading… → user-1`） |
| 源码 | `.ts` 零注释；`examples/` 零 `as`（no-comments 与 no-as 两道门） |

`feat/ui-signal` 上五个提交，每步一个，每步之后仓库全绿：

```text
88815c5 feat(ui): signal core
9399d58 feat(ui): task and Mount
4835485 feat(ui): dom rendering core
41b711b feat(ui): html mount demo
07b74a1 feat(ui): export surface and docs
```

第二轮 —— keyed 列表 diff、scope 链 context、分支惰性控制流与
`splitProps` —— 以另外四个提交交付。

## 已知边界

- **JSX 动态位传 accessor，不传值。** `{count}`，不是 `{count()}` ——
  调用会在构建时求值一次。自动包 thunk 的编译器是后续升级项，运行时
  不会变。
- **没有 VDOM。** 静态结构一次建好；动态点在注释标记之间原地替换。
  `mapArray` 以引用为键 —— 重复的原始值会塌缩，也没有 `key` prop —— 组件
  永不重跑：响应式刷新属于 `task`，不属于重新执行组件体。
- **ambient `defer` 在 owner 之外抛错。** async `yield*` 恢复之后或模块
  顶层注册，是立刻抛出的编程错误，不是静默泄漏。
- 无 SSR/hydration、无 Suspense 边界组件、无 `useSyncExternalStore` 胶水
  （`peek`/`subscribe` 口就是留给它的缝）。
