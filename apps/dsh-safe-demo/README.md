# dsh-safe-demo — Shrimp Lover on safe-ts + NSH

一个客户端 NSH 应用：**Shrimp Lover** 水族小店的目录与上架流程，用来验证 safe-ts
（`Safe<A, E>` / `task` / `Runtime`）在真实分层里的边界 —— 自己写的 query 缓存、只吃主题
token 的 `ui`、`NavStack` 路由、跨启动持久化。逻辑用 safe-ts，视图用 NSH 原语，两者只在两个
桥文件里相遇。

写入是真的：目录存在本地 mock 后端（`apps/mock-api`）的一个 object 里，上架/改名之后再读回来就是新值。

## 跑

后端先起，它是唯一的数据源：

```sh
cd apps/mock-api && bun run dev          # bun + hono，:8788

cd apps/dsh-safe-demo
nsh run .                 # 窗口里看；motion / 键盘 / 手感靠它
nsh check                 # 唯一的类型检查（TS 7）
nsh build                 # 打包器的类名与资源检查（check 看不到 View 里的字符串）
nsh test                  # headless，跑 *.test.tsx
nsh test --target macos --filter visual   # 真平台截图（headless 画不出图）
```

`CATALOG_BASE` 默认就是 `http://127.0.0.1:8788`，该 host 在 `nsh.json` 的 `capabilities` 里授权。
后端没起时应用照常开窗、首屏画存储里的值，写操作报 `network`。指向别处用 `DSH_CATALOG_BASE`
（换 host 要同时改授权）。

```sh
bash ~/.notebook/project/gjuoun/safe-ts/plan/scripts/mock-smoke.sh     # 后端 HTTP 契约（curl，无需 nsh）
bash ~/.notebook/project/gjuoun/safe-ts/plan/scripts/mock-live.sh      # 真适配器 ↔ 后端，跑 live.test.tsx
bash ~/.notebook/project/gjuoun/safe-ts/plan/scripts/nsh-demo-gate.sh  # check + build + test 一条命令
```

截图落在 `/tmp/jun/safe-6-nsh/shots`；`nsh-demo-shots.sh` 出图。

## 数据：一个目录一个 object

宿主没有"列出我创建的对象"的接口，所以**整个目录是一个 object**：

```
POST /objects            { name: "Shrimp Lover catalog", data: { currency: "CAD", version: 1, products: [...] } }
GET  /objects/{id}       读回目录（首启时写入种子商品）
PUT  /objects/{id}       上架 / 改名 / 库存都写回整份目录，带 If-Match: "<读到的 version>"
```

首次启动没有记住 id → `POST` 建目录、id 存进 `Storage`（`dsh-safe-demo:board-id`）、再 `GET`；
之后每次进入目录都 `GET` 一次真值，缓存只负责首屏不闪。

**版本前置条件**：每次成功写入 `data.version` +1；`If-Match` 对不上 → **409**，没带 → **428**，
两者在页面上都是 `conflict`（"someone else changed the board"）。这套前置条件由 `apps/mock-api`
真正执行；换成任何忽略 `If-Match` 的宿主就退化为后写者胜。

## 迁移：持久化信封 v1 → v2

旧版缓存是 `{ data, updatedAt }`（没有版本号）。`src/query/device.store.ts` 读时把它当 v1：
判定后按 `{ v: 2, data, updatedAt }` 交给缓存，下次写入即改写为 v2；解析不了、或来自更新
schema（`v > 2`）的条目直接丢弃、回到网络读取。条目 key 仍是 `q:<JSON(key)>`，旧安装无需清缓存。
标量（`dsh-safe-demo:appearance` / `:count` / `:board-id`）仍是裸字符串，不进信封。

## 结构

| 路径 | 是什么 |
|---|---|
| `App.tsx` | `SettingsProvider` + `NavStack`，把路由交给页面 |
| `src/nav.ts` | 路由联合类型与 `createNavStack`（参数进路由，不进共享 signal） |
| `src/pages/` | 四个屏：`list`（目录）/ `detail`（商品）/ `form`（上架）/ `settings` |
| `src/query/catalog/port.ts` | 目录端口：`load` / `save`，页面看不到传输 |
| `src/query/catalog/http-adapter.ts` | 真传输：`createHttpCatalog({ base })`，base 由组合根注入 |
| `src/query/catalog/memory-adapter.ts` | 进程内假适配器：同一个 fake shop，没有 socket |
| `src/query/catalog/fake-shop.ts` | 唯一的内存店铺：`create` / `load` / `save`（版本前置条件） |
| `src/query/catalog/repository.ts` | 页面唯一入口：`load` / `save` / `withProduct` / `withoutProduct` |
| `src/query/catalog/query.ts` | 目录缓存条目：key + loader + options，页面只写 `queryStore.useQuery(catalogQuery())` |
| `src/query/catalog/seed.ts` | 种子货架与 board 文档形状（适配器、mock、测试共用一份） |
| `src/query/catalog/index.ts` | 组合根：适配器只在这里被挑选并构造 |
| `src/query/device.store.ts` | `Storage` 的唯一写入者（`createDeviceStore`）：键前缀、`v: 2` 信封、读时迁移、驱逐、`change` 订阅；产物带 `_tag` |
| `src/query/device.ts` | 组合根：`Storage` 只在这里被命名一次 |
| `src/config.ts` | `CATALOG_BASE`：默认 `http://127.0.0.1:8788`（`apps/mock-api`），`DSH_CATALOG_BASE` 覆盖 |
| `../mock-api/` | 本地 mock 后端（bun + hono + safe-ts，:8788）：默认 base 就是它 |
| `src/query/http.client.ts` | `createHttpClient`：工厂注入 baseUrl / fetch / 默认头，`get` / `post` / `put` 返回 `Safe`，错误只有 http / conflict / network；产物带 `_tag` |
| `src/query/http.client.ts` 的错误工厂 | 失败的那句话在构造时就写好：`httpFailure` / `conflictFailure` / `networkFailure`；页面只读 `error.message` |
| `src/query/store.ts` | 缓存级桥（`createQueryStore`）：条目 = key + `signal<QueryState>` + safe-ts `task` + 订阅计数 + GC；文件末尾的组合根导出唯一 `queryStore` |
| `src/query/use-mutation.ts` | 一次 `Safe` 程序的 pending / error / success |
| `packages/safe-nsh` | 组件级桥（独立包 `@gjuoun/safe-nsh`，源码消费）：`useSafe({ fn, onSettle?, auto? })`、`checkState` |
| `src/store/settings.tsx` | `context()` 提供的外观与计数，经 `persist` 持久化 + `change` 同步 |
| `src/ui/` | 应用的样式层：薄组件，`tv` 变体表内联在各组件文件里，只用主题 token；图标只经 `icon.tsx` |
| `DESIGN.md` | 设计标准、motion token、每个屏的 motion inventory（写代码之前先写） |
| `bigface.json` | 主题：32 个 shadcn role + 14 个 `theme-*` |
| `tailwind.css` | 生成物：编辑器镜像 |
| `test/` | 页面级测试与它们的桩服务（`catalog-network.ts`），一个文件对应一个屏；单元测试留在源码旁，`nsh test` 递归跑 `*.test.tsx` |

## 三条纪律

1. **视图文件不 import `@gjuoun/safe-ts`；逻辑文件不 import `nsh`。** 认识两边的只有三处桥：
   `@gjuoun/safe-nsh`（组件级，`packages/safe-nsh`）、`src/query/store.ts`（缓存级），以及
   `src/query/catalog/*-adapter.ts`（传输级：`fetch` + `Safe`；页面永远看不到它）。
2. **一个 `useSafe` = 一段可独立开始 / 取消 / 重试的程序**；页面草稿是页面自己的 signal。
3. **一次提交 = 一个 `Safe.try` generator**（`useSafe({ fn, onSettle })`）：校验与写入都在生成器里
   `yield*`，落定在微任务之后，续做写在回调里 —— 不在 runner 里 `Runtime.runSync`。

## 数据层语义

- `queryStore.useQuery(catalogQuery())`：一个 spec 里同时给出 key / loader / options；三参数写法仍可用。
- SWR——旧值先画，后台再校验；`staleTime` 内不再请求。
- `queryStore.invalidate(prefix?)` / `queryStore.prefetch(key, run)` / `queryStore.setQueryData(key, next)`：标记过期、预取、乐观写。
- `persist: true`：条目经 `src/query/device.store.ts` 落到 `q:<JSON(key)>`，信封 `{ v: 2, data, updatedAt }`，
  旧的 `{ data, updatedAt }` 读时迁移、下次写入改写；重启先画存储里的值再校验。读不出来（坏信封、
  更新 schema）算 `unusable` 而不是 `miss`：驱逐一次再回网络，不会把一次读失败当成首启。
- 条目自己的 `task` 用 safe-ts 的取消语义：新一次 load 打断上一次，被打断的结果不写进缓存。

## 四个屏各证明什么

| 屏 | 证明 |
|---|---|
| 目录 | 同一 key 一次请求、下拉刷新、`List` 虚拟化、loading/error/empty 三态、首启建目录再读回 |
| 商品 | 缓存命中无闪烁、`NavPage` 栈、乐观改名 —— `PUT` 之后重新 `GET` 就是新名字、失败回滚 |
| 上架 | `useSafe({ fn })` 失焦校验、一个 `Safe.try` generator 一次提交、服务端失败保留草稿、成功后目录重取到新品 |
| 设置 | `context()` 全局状态、`Storage` 持久化并跨启动恢复、`change` 事件同步另一窗口、`Select` / `Switch` |

## 生成命令

```sh
bun scripts/gen-tailwind-css.ts apps/dsh-safe-demo        # 改了主题之后（在仓库根）
```