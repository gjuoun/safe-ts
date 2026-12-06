# 01-hello — safe-ts on NSH

验证 safe-ts（`Safe<A, E>` / `task` / `Runtime`）在 Native Shell 上的边界层：
**逻辑用 safe-ts，视图用 NSH 原语**，中间只有一个 35 行的翻译器。

## 跑

```sh
nsh run .        # App.tsx
nsh test         # 3 个测试
nsh check        # TS 7 类型检查
```

## 结构

| 路径 | 是什么 |
|---|---|
| `lib/safe.tsx` | 单次程序：`useSafe(build, { auto })` —— task 的四态 → NSH signal |
| `lib/safe-query.tsx` | 数据层：`safeQuery({ key, run, staleTime, gcTime, retry, refetchInterval })` + `queryClient` |
| `App.tsx` | 两张卡：Shared（同 key 两个 panel + Invalidate）、Form（纯函数，`computed`） |
| `components/` | Bigface 外观（`*.tv.ts` 变体表 + 薄组件），demo 复用 |
| `bigface.json` | 主题：32 个 shadcn role + 14 个 `theme-*`，与 `sites/packages/bigface-shadcn-ui` 一致 |
| `tailwind.css` | 编辑器镜像（生成物，nsh 不读） |
| `class-probe.tsx` | 变体类名的 build 检查（生成物；`*.tv.ts` 的类名只靠它检查） |
| `lessons/` | 01–06 讲义（NSH 基础、主题、token 链、官方写法、心智模型） |
| `reference/` | 官方文档副本，可 `rg` |

## 三条纪律

1. **视图文件不 import `@gjuoun/safe-ts`**；逻辑文件不 import `nsh`。唯一同时认识两边的是 `lib/safe.tsx`
2. **一个 `useSafe` = 一段可独立开始 / 取消 / 重试的程序**，不是一个状态容器
3. **纯函数用 `computed` + `Runtime.runSync`**，不进 `useSafe`（没有过程可取消）

## 两个生成命令

```sh
bun scripts/gen-class-probe.ts && nsh build class-probe.tsx   # 改了 *.tv.ts 之后
bun scripts/gen-tailwind-css.ts apps/01-hello                # 改了主题之后（在仓库根）
```
