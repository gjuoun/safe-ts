# 07 · 数据层：`resource` 缺什么，我们能补什么

## `resource` 已经有的

- 值 / `loading()` / `error()` / `state()`（unresolved·pending·ready·refreshing·errored）
- `refetch()`、`mutate(value)`（乐观写）
- source 是 tracked 的：key 变 → 自动重载
- 只有最新一次算数；组件卸载自动 abort；`info.signal` 直接喂 fetch

## 它缺的（按痛的顺序）

| # | 缺什么 | 后果 |
|---|---|---|
| 1 | **没有 key 级缓存/去重** | 两个组件读同一个 URL → 两次请求。resource 是"每个调用点一个" |
| 2 | **没有注册表，无法批量失效** | 改完数据只能手动 `refetch()` 你手上那一个，别的组件不知道 |
| 3 | **错误没有类型** | `error()` 是 `Error`/unknown，UI 里没法按错误码分支 |
| 4 | **没有重试/退避** | 得自己写 `refetch` 循环，且没有 attempt 语义 |
| 5 | **mutate 没有回滚** | 乐观写失败后要手动恢复旧值 |
| 6 | **没有 select/transform** | 大 payload 每次全量返回，派生值要自己 `computed` |
| 7 | **没有依赖查询** | B 依赖 A 的结果，只能塞进 A 的 fetcher 里 |
| 8 | **没有 staleTime / 后台重验** | 每次挂载都重新拉 |

## 三种补法

### A. 缓存层（薄，~60 行）

```ts
const registry = new Map<string, Resource<unknown>>();

export function query<T>(key: string, fetcher: (info) => Promise<T>): Resource<T> {
	let found = registry.get(key);
	if (!found) {
		found = resource(() => key, fetcher);
		registry.set(key, found);
	}
	return found;
}

export function invalidate(prefix: string) {
	for (const [key, r] of registry) if (key.startsWith(prefix)) r.refetch();
}
```

拿到：去重、共享、按前缀失效。丢掉：GC（registry 永不释放）、类型化错误、重试。

### B. safe-ts 当引擎（~120 行）

`Map<key, Runner>` + `task` + `Policy.exponential` + `Safe<A, E>`。
拿到：去重、类型化错误、重试退避、取消、`mutate` 回滚可以做成 `Safe.defer`。
丢掉：NSH 的 `refreshing` 语义要自己实现，代码量翻倍。

### C. 提上游

给 NSH 建议 `query(key, fetcher, { staleTime })`：内部就是 A，但由引擎维护 registry + GC。
我们的 app 侧只写调用。

## 一个先决问题：真的需要缓存吗

React Query 的价值主要来自"很多组件重叠消费同一份数据 + 频繁失效"。
原生 app 里屏幕少、生命周期短，"挂载时拉、卸载时 abort"通常够用。

判断标准：**同一个 key 会不会被两个以上屏幕同时需要，且失效后要一起更新？**
- 会 → 需要 A/B/C
- 不会 → `resource` 直接用，别加抽象

## 建议

1. 先按 C 的标准盘一下我们实际有几个共享 key（现在 demo 里是 0 个）
2. 如果 ≤ 2 个，用 A 的 60 行就够，别引入 safe-ts
3. 只有当"错误要按类型分支"或"要退避重试"成为主线时，才走 B
