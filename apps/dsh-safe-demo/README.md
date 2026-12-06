# dsh-safe-demo — Shrimp Lover on safe-ts + NSH

一个客户端 NSH 应用：**Shrimp Lover** 水族小店的目录与上架流程，用来验证 safe-ts
（`Safe<A, E>` / `task` / `Runtime`）在真实分层里的边界 —— 自己写的 query 缓存、只吃主题
token 的 `ui`、`NavStack` 路由、跨启动持久化。逻辑用 safe-ts，视图用 NSH 原语，两者只在两个
桥文件里相遇。

写入是真的：目录存在 `api.restful-api.dev` 的一个 object 里，上架/改名之后再读回来就是新值。

## 跑

```sh
nsh run .                 # 窗口里看；motion / 键盘 / 手感靠它
nsh check                 # 唯一的类型检查（TS 7）
nsh build                 # 打包器的类名与资源检查（check 看不到 View 里的字符串）
nsh test                  # headless，跑 *.test.tsx
nsh test --target macos --filter visual   # 真平台截图（headless 画不出图）
```

截图落在 `/tmp/jun/safe-6-nsh/shots`；日常用仓库 kb 的 `plan/scripts/nsh-demo-gate.sh`
（check + build + test 一条命令）与 `nsh-demo-shots.sh`。

## 数据：一个目录一个 object

宿主没有"列出我创建的对象"的接口，所以**整个目录是一个 object**：

```
POST /objects            { name: "Shrimp Lover catalog", data: { currency: "CAD", products: [...] } }
GET  /objects/{id}       读回目录（首启时写入种子商品）
PUT  /objects/{id}       上架 / 改名 / 库存都写回整份目录
```

首次启动没有记住 id → `POST` 建目录、id 存进 `Storage`（`dsh-safe-demo:board-id`）、再 `GET`；
之后每次进入目录都 `GET` 一次真值，缓存只负责首屏不闪。

## 结构

| 路径 | 是什么 |
|---|---|
| `App.tsx` | `SettingsProvider` + `NavStack`，把路由交给页面 |
| `src/nav.ts` | 路由联合类型与 `createNavStack`（参数进路由，不进共享 signal） |
| `src/pages/` | 四个屏：`list`（目录）/ `detail`（商品）/ `form`（上架）/ `settings` |
| `src/query/shop.ts` | 目录模型：`loadCatalog` / `saveCatalog` / 种子上架 / `priceLabel` |
| `src/query/http.ts` | `getJson` / `postJson` / `putJson`：给 `fetch` 包一层 `Safe`，错误只有 http / network / storage |
| `src/query/store.ts` | 缓存级桥：条目 = key + `signal<QueryState>` + safe-ts `task` + 订阅计数 + GC |
| `src/query/use-mutation.ts` | 一次 `Safe` 程序的 pending / error / success |
| `src/lib/safe.tsx` | 组件级桥：`useSafe(build, { auto })`、`checkState`、`outcomeOf` |
| `src/store/settings.tsx` | `context()` 提供的外观与计数，`Storage` 持久化 + `change` 同步 |
| `src/ui/` | 应用的样式层：`*.tv.ts` 变体表 + 薄组件，只用主题 token；图标只经 `icon.tsx` |
| `DESIGN.md` | 设计标准、motion token、每个屏的 motion inventory（写代码之前先写） |
| `bigface.json` | 主题：32 个 shadcn role + 14 个 `theme-*` |
| `class-probe.tsx` / `tailwind.css` | 生成物：变体类名探针、编辑器镜像 |

## 三条纪律

1. **视图文件不 import `@gjuoun/safe-ts`；逻辑文件不 import `nsh`。** 同时认识两边的只有两个桥：
   `src/lib/safe.tsx`（组件级）与 `src/query/store.ts`（缓存级）。
2. **一个 `useSafe` = 一段可独立开始 / 取消 / 重试的程序**；页面草稿是页面自己的 signal。
3. **纯函数用 `outcomeOf`（`Runtime.runSync`）**，不进 `useSafe` —— 没有过程可取消。

## 数据层语义

- `useQuery(key, run, { staleTime, persist })`：SWR——旧值先画，后台再校验；`staleTime` 内不再请求。
- `invalidate(prefix?)` / `prefetch(key, run)` / `setQueryData(key, next)`：标记过期、预取、乐观写。
- `persist: true`：条目落到 `Storage` 的 `q:<JSON(key)>`，重启先画存储里的值再校验。
- 条目自己的 `task` 用 safe-ts 的取消语义：新一次 load 打断上一次，被打断的结果不写进缓存。

## 四个屏各证明什么

| 屏 | 证明 |
|---|---|
| 目录 | 同一 key 一次请求、下拉刷新、`List` 虚拟化、loading/error/empty 三态、首启建目录再读回 |
| 商品 | 缓存命中无闪烁、`NavPage` 栈、乐观改名 —— `PUT` 之后重新 `GET` 就是新名字、失败回滚 |
| 上架 | `useSafe(..., { auto: false })` 失焦校验、纯函数决定能否提交、服务端失败保留草稿、成功后目录重取到新品 |
| 设置 | `context()` 全局状态、`Storage` 持久化并跨启动恢复、`change` 事件同步另一窗口、`Select` / `Switch` |

## 两个生成命令

```sh
bun scripts/gen-class-probe.ts                            # 改了 *.tv.ts 之后（在 app 目录）
bun scripts/gen-tailwind-css.ts apps/dsh-safe-demo        # 改了主题之后（在仓库根）
```