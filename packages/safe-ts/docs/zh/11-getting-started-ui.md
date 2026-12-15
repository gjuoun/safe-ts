# 11 · 上手：UI 层

从 `bun install` 到一棵会响应 signal 的真实 DOM 树，十分钟。两块都在
`@gjuoun/safe-ui`：[第 10 章](./10-ui-report.md) 的响应式图（`signal`/
`computed`/`task`/`watch`），加渲染器 —— 无 VDOM，组件只跑一次，动态位传
accessor。

## 安装与构建

```sh
bun install
bun run build
```

每个包各发自己的 `dist/`：`@gjuoun/safe-ts` 是核心，`@gjuoun/safe-ui` 是
响应式图加渲染器，所以一个 import 就够一个组件文件：

```tsx
import { Runtime } from "@gjuoun/safe-ts";
import { Safe, computed, render, signal, task } from "@gjuoun/safe-ui";
```

## tsconfig

JSX 转换用 TypeScript 自带的 automatic runtime —— 零插件。四个设置加一个
`paths` 别名：

```jsonc
{
	"compilerOptions": {
		"lib": ["ESNext", "DOM", "DOM.Iterable"],
		"jsx": "react-jsx",
		"jsxImportSource": "@gjuoun/safe-ui",
		"paths": {
			"@gjuoun/safe-ui": ["./packages/safe-ui/src/index.ts"],
			"@gjuoun/safe-ui/jsx-runtime": ["./packages/safe-ui/src/jsx-runtime.ts"],
			"@gjuoun/safe-ui/jsx-dev-runtime": ["./packages/safe-ui/src/jsx-runtime.ts"]
		}
	}
}
```

`tsc` 通过别名解析 `@gjuoun/safe-ui/jsx-runtime` —— 该模块导出 `jsx`/`jsxs`/
`jsxDEV`/`Fragment`，以及 `tsc` 做类型检查所依据的 `JSX` 命名空间。Bun
的打包器读同一份 `paths`：dev 模式下它的转换会导入 `jsx-dev-runtime`
入口，所以有第三行。消费已发布的包时，整块 `paths` 都可以删掉，改为一并安装：

```sh
bun add @gjuoun/safe-ts @gjuoun/safe-ui
```

`@gjuoun/safe-ui` 以 peer 方式依赖核心，运行时只有一个 core `Safe`。import
这个包会在那同一个对象上激活 `component` —— 接口增强加 `Object.assign` —— 所以
无论从哪个包 import，`Safe` 都是同一个对象。在应用入口 import 一次 UI 包，之后每
个模块都能看到 `Safe.component`，类型和值都在。

## 从零跑 demo

```sh
bun build examples/ui/app.tsx --outdir examples/ui/dist --target browser
open examples/ui/index.html
```

`examples/ui/index.html` 以 module 方式加载 `./dist/app.js` —— 一个 bundle，
不需要服务器。无头校验：

```sh
bun run ~/.notebook/project/gjuoun/safe-ts/plan/scripts/verify-ui-mount.ts
```

## 第一步 —— `signal` 和一个按钮

状态活在闭包里；组件体只跑一次。`{count}` 传的是 accessor 本身（见下面的
约定）；`onClick` 是普通事件监听，接一次线，随组件的 scope 一起摘除。

```tsx
const Counter = Safe.component(function* () {
	const count = signal(0);

	return (
		<button type="button" onClick={() => count(count() + 1)}>
			{count}
		</button>
	);
});

const app = Safe.try(function* () {
	const node = yield* render(Counter());
	document.body.appendChild(node);
	yield* Safe.defer(() => {
		node.parentNode?.removeChild(node);
	});
	yield* Safe.call(() => new Promise<never>(() => {}));
});

Runtime.run(app);
```

这段挂载写法就是全部的生命周期故事：`render` 压入 run 的 root scope，
所有 watch、监听、task 都注册进去，末尾那个 `Safe.call` 把 run 拿住不放。
abort 它（丢掉 controller、退出进程），整棵树自动拆掉 —— 节点移除、watch
死掉、在途 task 中断 —— 全程没有一处手动清理。

## 第二步 —— `computed` 和 accessor 子节点

派生状态用 `computed`；依赖图自己跟踪，只在被读时重算，一次 flush 每个
observer 只通知一次。

```tsx
const count = signal(0);
const double = computed(() => count() * 2);

const Counter = Safe.component(function* () {
	return (
		<h1>
			{count} ×2 = {double}
		</h1>
	);
});
```

一次写入只更新标记之间的那几个文本节点 —— `count(5)` 动一个 comment
界定的区域，没有任何东西重渲染。

## 第三步 —— `task` 加 `onSuspense` 与 `onFail`

`task` 把一段 `Safe` 挂进图；它的值是 `Mount` —— `initial`、`pending`，或
一个 `Outcome`。下面的组件 yield 这段 fetch，于是免费获得异步性，它的
`E` 流向挂载点：

```tsx
const userId = signal(1);

const fetchUser = (id: number) =>
	Safe.call(
		(): Promise<{ name: string }> => fetch(`/api/user/${id}`).then((r) => r.json()),
		(thrown): ApiErr => errs.network(String(thrown), `/api/user/${id}`),
	);

const UserCard = Safe.component(function* () {
	const data = yield* fetchUser(userId());
	return <p class="card">{data.name}</p>;
});
```

挂载点决定失败长什么样。`onSuspense` 可选；只要 `E` 不是 `never`，
`onFail` 类型上必填 —— 先把错误通道消掉（`catchTag`），或者给槽：

```tsx
const App = Safe.component(function* () {
	return (
		<main>
			<UserCard
				onSuspense={() => <p class="card">loading…</p>}
				onFail={(error) => <p class="card">failed: {error.network.message}</p>}
			/>
		</main>
	);
});
```

`die` 不会冒过这条边界：经 `render` 的 `onDefect` 上报（缺省
`console.error`），渲染成 `onDie` 或空槽。要依赖驱动的重新抓取 —— 新
`userId`、中断旧请求 —— 把 `task` 放在模块层，用 `computed` 读它；组件
在挂载时抓一次，会重跑的是 `task`。

## `Safe.component`：generator 还是普通函数

```tsx
export type Component<P, E> = (
	props?: P & SlotProps<E> & { children?: Child },
) => Node & Safe<Node, E>;

export function component<P, Y extends Yieldable>(
	body: (props: P) => Generator<Y, Node, any>,
): Component<P, YieldError<Y>>;
```

| | generator（`Safe.component`） | 普通函数 |
|---|---|---|
| 函数体 | `yield*` 任意 `Safe` —— 异步数据、重试、编排 | 同步，返回 `Node` |
| 清理 | 每实例 `yield* Safe.defer(fn)` | 没有自己的 scope —— 绑到最近的组件祖先 |
| 错误通道 | `E` 流向挂载点槽位 | 无 —— 只做布局 |
| 何时用 | 组件拥有数据或资源 | 组合别的组件 |

组件的产物既可插入也可物化 —— 当 JSX 标签、子值、`materialize` 输入都
行。

## 约定：传 accessor，别传调用

`{count}` 是绑定；`{count()}` 是快照。被调用的表达式在构建元素时求值
一次 —— 静态文本正确，动态位就死了。prop 同理：`class={theme}` 是绑定，
`class={theme()}` 不是。自动包 thunk 的转换是以后的编译器升级项；运行时
的契约就是这个函数本身。

## `ref`：不逃出模型的元素访问

`ref` 不是属性 —— `setProp` 拦截它。函数值在元素刚创建、尚未插入时同步
执行（Solid 的时机）；对象值会被赋 `current`：

```tsx
const input: { current?: HTMLInputElement } = {};

const Form = Safe.component(function* () {
	return (
		<main>
			<input ref={input} />
			<input ref={(el) => el.focus()} />
		</main>
	);
});
```

回报在第三方粘合。ref 回调在组件的同步体内执行，所以其中的 `defer` 注册
到组件自己的 scope —— 组件离开树时，清理恰好触发：

```tsx
const Chart = Safe.component(function* () {
	return (
		<canvas
			ref={(el) => {
				const chart = new ChartLibrary(el, { data: series() });
				defer(() => chart.destroy());
			}}
		/>
	);
});
```

没有 `onCleanup`，没有 `useEffect` 返回值：拥有这个元素的 scope 负责它
的拆除。
## 接下来

- [第 10 章](./10-ui-report.md) —— 交付面、语义、门禁证据
- [ARCHITECTURE.md](../../ARCHITECTURE.md) —— 设计笔记（observer 栈、
  ambient scope、臂的生命周期、收容语义）
- [`examples/ui/app.tsx`](../../examples/ui/app.tsx) —— 完整 demo，所有原语
  集于一文件
- [`test/ui.test.ts`](../../test/ui.test.ts) —— 语义的可执行版本
