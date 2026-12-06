# dsh-safe-demo — safe-ts on NSH 的全功能客户端

一个客户端 NSH 应用，用来验证 safe-ts（`Safe<A, E>` / `task` / `Runtime`）在真实分层里的边界：
一层自己写的 query 缓存、一层只吃主题 token 的 `ui`、`NavStack` 路由、持久化设置。
逻辑用 safe-ts，视图用 NSH 原语，两者只在两个桥文件里相遇。

## 跑

```sh
nsh run .                 # 窗口里看；motion / 键盘 / 手感靠它
nsh check                 # 唯一的类型检查（TS 7）
nsh build                 # 打包器的类名与资源检查（check 看不到 View 里的字符串）
nsh test                  # headless，跑 *.test.tsx
nsh test --target macos --filter visual   # 真平台截图（headless 画不出图）
```

截图落在 `/tmp/jun/safe-6-nsh/shots`；日常用仓库 kb 的
`plan/scripts/nsh-demo-gate.sh`（check + build + test 一条命令）和 `nsh-demo-shots.sh`。

## 结构

| 路径 | 是什么 |
|---|---|
| `App.tsx` | `SettingsProvider` + `NavStack`，把路由交给页面 |
| `src/nav.ts` | 路由联合类型与 `createNavStack`（参数进路由，不进共享 signal） |
| `src/pages/` | 四个屏：`list` / `detail` / `form` / `settings` |
| `src/ui/` | 应用的样式层：`*.tv.ts` 变体表 + 薄组件，只用主题 token |
| `src/ui/icons/` | 唯一图标家族（20pt 描边 SVG），只经 `src/ui/icon.tsx` 上色 |
| `src/query/store.ts` | 缓存级桥：条目 = key + `signal<QueryState>` + safe-ts `task` + 订阅计数 + GC |
| `src/query/http.ts` | `getJson` / `postJson`：给 `fetch` 包一层 `Safe`，错误只有 `http` / `network` |
| `src/query/use-mutation.ts` | 一次 `Safe` 程序的 pending / error / success，加 `onSuccess` / `onError` |
| `src/lib/safe.tsx` | 组件级桥：`useSafe(build, { auto })`、`checkState`、`outcomeOf` |
| `src/store/settings.tsx` | `context()` 提供的外观与计数，`Storage` 持久化 + `change` 同步 |
| `DESIGN.md` | 设计标准、motion token、每个屏的 motion inventory（写代码之前先写） |
| `bigface.json` | 主题：32 个 shadcn role + 14 个 `theme-*` |
| `class-probe.tsx` | 生成物：`*.tv.ts` 能产出的每个类名，让 `nsh build` 逐个检查 |
| `tailwind.css` | 生成物：编辑器镜像（nsh 不读） |
| `lessons/` | 01–07 讲义（NSH 基础、主题、token 链、心智模型、数据层） |
| `reference/` | 官方文档副本，可 `rg` |

## 三条纪律

1. **视图文件不 import `@gjuoun/safe-ts`；逻辑文件不 import `nsh`。** 同时认识两边的只有两个桥：
   `src/lib/safe.tsx`（组件级）与 `src/query/store.ts`（缓存级）。
2. **一个 `useSafe` = 一段可独立开始 / 取消 / 重试的程序**，不是一个状态容器；页面里的草稿是页面自己的 signal。
3. **纯函数用 `outcomeOf`（`Runtime.runSync`）**，不进 `useSafe` —— 没有过程可取消。

## 数据层语义

- `useQuery(key, run, { staleTime, persist })`：SWR——旧值先画，后台再校验；`staleTime` 内不再请求。
- `prefetch(key, run)`：没有读者也先取，列表按下时把详情页的首帧准备好。
- `invalidate(prefix?)`：标记过期，有读者的立刻重取。
- `setQueryData(key, next)`：乐观写入；失败时用调用方捕获的旧值回滚。
- `persist: true`：条目落到 `Storage` 的 `q:<JSON(key)>`，重启先画存储里的值再校验。
- 条目自己的 `task` 用 safe-ts 的取消语义：新一次 load 打断上一次，被打断的结果不写进缓存。

## 四个屏各证明什么

| 屏 | 证明 |
|---|---|
| List | 同一 key 一次请求、`staleTime` 命中缓存、下拉刷新、`List` 虚拟化、loading/error/empty 三态 |
| Detail | 按下预取（缓存命中无闪烁）、`NavPage` 栈、乐观改标题与失败回滚、`popOnBack` 跟随脏状态 |
| Form | `useSafe(..., { auto: false })` 失焦校验、纯函数决定能否提交、提交错误面、成功后失效列表 |
| Settings | `context()` 全局状态、`Storage` 持久化并跨启动恢复、`change` 事件同步另一窗口、`Select` / `Switch` |

## 两个生成命令

```sh
bun scripts/gen-class-probe.ts                            # 改了 *.tv.ts 之后（在 app 目录）
bun scripts/gen-tailwind-css.ts apps/dsh-safe-demo        # 改了主题之后（在仓库根）
```