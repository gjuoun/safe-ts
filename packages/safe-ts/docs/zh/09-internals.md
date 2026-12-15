# 9 · 内部实现：原本写在代码注释里的语义

这一章收编了"代码内零注释"规则生效前留在源码里的设计说明。改 `src/` 之前先读它。

## `Safe.call` 是唯一的边界

一个 Safe 能做的所有事都收进一个构造器：

- `Safe.call(fn)` — `fn` 在 `run` 时执行（lazy，每次 run 都重跑）。未声明
  `mapErr` 时抛异常是 `die` —— 一个缺陷，永远不是声明过的失败。
- `Safe.call(fn, mapErr)` — 声明了 `mapErr`：throw 或 rejection 变成
  `fail(mapErr(thrown))`。
- `Safe.call` 拒绝 generator function：编排是 `Safe.try` 的职责，在这里接受一个会
  悄悄走错路。
- 传给 `fn` 的 scheduler 是 run 自己的 `CallScheduler`：sleep、定时器和
  `onCancel` 都绑在 run 的 signal 和 clock 上，取消不会给每次调用多挂一个
  listener。

`call` 上的 `sealed = true` 表示它的 promise 已经把 rejection 转成了 `Outcome`，
`exec` 不必再包一层 —— 热路径的省法。

## `Safe.try`：编排和隐式 scope

`Safe.try` 运行 generator body：

- `yield* safe` 驱动这个 Safe 并把值送回；非 success 的 Outcome 停住 body。
- `yield safe`（裸 yield）是热路径写法 —— 跳过 `yield*` 的委托循环，每步约省
  26 ns；值以 `TNext` 回来，需要强转。
- body 是 lazy 的：`run` 之前什么都不执行，每次 `run` 重跑 —— 这正是 `retry`
  依赖的东西。

**隐式归属者：** body 在一个新 `Ctx` 里跑，body 产出 Outcome 时它关闭
—— 成功、失败、缺陷、中断都算。`Safe.defer` 登记到这里，所以 `try` 里的
`defer` 在 body 出边界时结算 —— `using` 块的边界。这是刻意的语义选择：
资源的寿命恰好等于用它那段代码的寿命。

## `Safe.defer`：唯一的清理原语

两个 overload，一条规则 —— "最后一个参数是出边界要跑的东西"：

```ts
import { Safe } from "@gjuoun/safe-ts";

declare const metrics: { end(tag: string): void };
declare const open: () => Safe<{ close(): void }, never>;

const program = Safe.try(function* () {
  yield* Safe.defer((outcome) => metrics.end(outcome._tag));
  const conn = yield* Safe.defer(open(), (c, outcome) => c.close());
  return conn;
});
```

**为什么需要两参形态：** 如果 acquire 和登记是两个 yield，abort 插中间会留下一个
没人管的活资源。两参形态把 `acquire` 放在 `NEVER_ABORTED` 下跑，并在同一步里登记
release —— 要么根本没拿到，要么拿到且释放已登记。登记先于 interrupt 检查：已经中止的
run 也会把 finalizer 记下来。

`Pipe.defer(fn)` 是同一个想法绑在单个 Safe 上 —— 不需要 scope，那个 Safe 一出结果
就触发。

## 融合方法：`map`、`flatMap`、`tap`、`catchAll`

`Safe.try` 每步进一个 `yield*` 大约要花 59 ns —— 这笔开销来自生成器机器，而不是 driver。
四个实例方法完全绕开生成器：每次调用往同一条链的一个 op 列表追加，driver 用平坦循环遍历
它，于是十步流水线只分配一个缓冲区，而不是十个嵌套 Safe。

```ts
import { Safe } from "@gjuoun/safe-ts";

const lookup = (id: number) => Safe.call(() => ({ id, name: "demo" }));

const program = Safe.call(() => 7)
  .map((n) => n + 1)
  .flatMap((n) => lookup(n))
  .tap((user) => String(user.name))
  .catchAll(() => Safe.call(() => ({ id: 0, name: "fallback" })));
```

让这张列表保持安全的规则，后续改动不能再破坏：

- **`flatMap` 与 `catchAll` 在当前 `ctx` 里就地驱动**返回的 Safe —— 同一个 scope、同一个
  signal。因此在 `flatMap` 体内注册的 `Safe.defer` 随外层运行释放，不会更晚。
- **链尾只归一条链所有。** 只有在 `ops.length === count` 时才就地追加；从同一个中间节点第二次
  追加会先复制，于是分叉（`a.map(f)` 与 `a.map(g)`）不会污染任何一侧。
- **遇到异步 op 时整条走法切换为 promise 链**，其余 op 仍按顺序应用；拒绝变成 `die`，与其他
  边界一致。
- **`map` 或 `tap` 里的抛错是 `die`**，与没有 `mapErr` 的 `Safe.call` 抛错完全一致。

## `Runtime.runSync`：同步入口

`Runtime.run` 返回 promise；`Runtime.runSync` 拒绝返回。只要程序或 finalizer 触到 promise，
它就返回一个携带 `TypeError`、点名 `Runtime.run` 的 `die`，而不是把异步性藏起来。

```ts
import { Runtime, Safe } from "@gjuoun/safe-ts";

const sync = Runtime.runSync(
  Safe.try(function* () {
    return (yield* Safe.ok(2)) * 3;
  }),
);
```

两个入口共用同一套 runner —— 同一个 scope、同一份 `Outcome` 归一化、同样的 finalizer 顺序；
同步入口只是断言没有任何东西被推迟。

## 热路径不能重新学到的教训

- **`sealed`** 标记「body 的 promise 已经把拒绝映射成 `Outcome`」，`exec` 因此省掉一个
  `.then`。把内部组合子取消 sealed，每次调用就多一次分配。
- **标记判断走 `instanceof`，不要探测属性。** 在每个 yielded 值上探测 `.fast` 字段曾是一次
  多态读取，值 `success` 车道约 13%。
- **outcome 的臂要小。** 单态四字段 `Outcome` 让同一条车道回退；四个臂各保持自己的形状，
  只有 `interrupt` 是冻结单例。
- **同步落地的 body 不能碰 `AbortController`。** `abort()` 约 950 ns，而构造一个约 90 ns，
  所以 `timeout` 对这类 body 直接返回，既不上定时器也不 abort。
## `Outcome`：四臂，一种分类

`success | fail | die | interrupt` —— 工作所有可能的结束方式，扁平、不嵌套。
`die` 是缺陷：没人声明过的 throw。`interrupt` 是取消。yield 返回 `Outcome` 本身
（而不是再包一层）每步省一次分配。

## 归属者和 finalizer

归属者就是 `Ctx` 本身：它收集 `Finalizer`，在关闭时 LIFO 执行。没有单独的生命周期
对象需要传递，而 `Safe.defer` 是唯一往里面加东西的方式。

- 每个 finalizer 都执行，哪怕前面的抛了异常。
- finalizer 抛异常会把 `success` 变成 `die`；其他结局保留自己的原因。
- `run` 建 root `Ctx`；`Safe.try` 每个 body 派生一个；`retry` 每次 attempt 派生
  一个 —— 失败 attempt 的资源在下一次开始前就释放。

## 中断：协作式，不是强杀

`uninterruptible` 给区域屏蔽 run 的 signal；`interruptible` 在里面恢复。屏蔽期间
的 abort 在区域退出时被看到 —— 结局变 `interrupt`，`die` 保持 `die`。停止是
signal 协作：body 不听 signal 就继续跑，直到它自己落地。

## 扩展 `Safe`：接口增强加激活

给静态面加成员的包（`safe-ui` 的 `component`、`safe-adapters` 的 `zod`）两件
事一起做：`declare module "@gjuoun/safe-ts" { interface SafeStatics { … } }` 增强
core 声明的扩展口，模块体再执行 `Object.assign(CoreSafe, { … })` —— 即激活。任何
程序里只有一个 `Safe` 对象；import 扩展包这个动作就是把成员装到它上面。

- `SafeStatics` 就是 core 为此留的空接口扩展口（`interface SafeStatics extends
  SafeBaseStatics {}`），它存在的意义就是被增强。
- 只有一个对象，组合就是免费的：同一程序里 import 两个扩展包，两个成员都落在同一
  个 `Safe` 上，类型和值都在。
- 代价是纪律。接口增强是全程序生效的，而激活取决于 import 图，于是一个从没加载扩
  展模块的文件也能通过类型检查。约定：扩展 subpath 在应用入口 import 一次，测试在
  setup 里 import。扩展包把该模块标为 side effect，bundler 不会把它摇掉。
- 这套替换了复制式 extend 辅助函数（`Object.assign(Object.create(self), members)`）。
  副本让每个扩展成为独立对象：静态方法只在原型链上可见，`Object.keys` 看不见 core
  成员，也没法把两个扩展组合进一个对象。隔离上正确，实践上错误 —— 机制被反转，辅
  助函数已删除。

## driver

`drive` 泵 generator：同步步骤走同步循环，一旦某个步骤的 promise 是真的就切到异步
延续。某个步骤非 success 或 signal 已中止时调 `it.return()` —— body 里每个 `finally`
都会跑，async 的也会被等 —— 然后经 `closedOutcome` 收口（throw 的 finally 只在 body
成功时才算缺陷）。
