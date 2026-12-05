# 12 · 服务端渲染与水合

`@gjuoun/safe-ssr` 把同一棵组件树在服务端渲染成 HTML，再在客户端把它“接回活”。一次渲染、一次绑定——没有 VDOM、没有 diff、组件也不重跑。

## 形状

```ts
import { hydrate } from "@gjuoun/safe-ssr/hydrate";
import { renderToString, renderToStringAsync } from "@gjuoun/safe-ssr";
```

`renderToString(input)` 在 string backend 下跑组件、在渲染作用域内抽干 pending `task`、返回 `{ html }`。输出带注释 marker——根部 `<!--[-->…<!--]-->`、动态文本区 `[c`、组件臂 `[m<slot>`、分支 `[b<n>`——这就是 `hydrate` 消费的契约。

客户端的 `hydrate(input, target)` 用 descriptor backend 再跑一遍组件，然后自顶向下把描述符绑到服务端节点上——元素被认领、属性补齐、监听器/ref/指令重放——之后的每次写入直接落到真实 DOM。某个区域接不上就只重建那个区域；除非根断掉，整页不重挂。

## 异步子组件

`Safe.component` 的子树是懒挂载的——服务端 pending 的 `task` 先渲染 `onSuspense`，标 `[mp` 让 hydrate 知道这块是临时的。同步 `renderToString` 留下 fallback 让客户端自己再取一次（这是 v1 明确的双取代价）；`renderToStringAsync` 先在渲染作用域里抽干所有 pending 任务，再输出已落地的臂（`[mk`）。

## 服务端跳过的东西

`use:` 指令、`ref`、事件监听器不序列化——它们记录到描述符上，`bind` 在认领的元素上重放。函数值 prop 永远不会进输出（不会有 `onclick="…"`）。
