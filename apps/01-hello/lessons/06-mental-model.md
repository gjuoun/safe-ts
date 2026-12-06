# 06 · 心智模型：React 的 props 是值，NSH 的 props 是接线

## 一句话

**React 的组件是模板，数据一变就重新执行模板。NSH 的组件是构造函数，只跑一次，把线接好；之后数据变，信号沿着线走，房子不重建。**

## 对照

| | React | NSH |
|---|---|---|
| 组件函数 | 每次数据变都重跑 | **只跑一次** |
| props | 一次渲染的**值快照** | **getter**，每次读才求值 |
| 重新渲染 | 整棵子树重新执行 | 没有重渲染；只有**读过它的那个表达式**重算 |
| 状态 | `useState`，触发重渲染 | `signal()`，触发依赖它的表达式 |
| 派生值 | `useMemo` + 依赖数组 | `computed()`，自动追踪 |
| 副作用 | `useEffect` + 依赖数组 | `effect()`，自动追踪 |
| 列表 | key + diff | `<Each>` 显式按 key 复用 |

React 的复杂度来自"什么时候重跑、闭包捕获了哪一版值"；NSH 把这些全删了，代价是你要理解**"在哪读"决定"跟不跟"**。

## 房子和电线

```
组件函数体   = 施工阶段，跑一次，搭结构
JSX 里的表达式 = 电线，接到数据源上
数据变       = 电流过来，电线另一头的原生 view 变
```

所以：

- 写在**函数体**里的读操作 → 施工时取一次，之后不再动（快照）
- 写在**JSX 属性 / 子节点 / 闭包**里的读操作 → 接了线，数据变就重算

## 五条判断规则

1. **写在 JSX 里就自动接线**：`<Text>{props.label}</Text>`、`<View class={cls()}>` —— 不用想
2. **要在函数体里算出中间值** → 用闭包 `const parts = () => …`，别用值
3. **函数体里读 props 想要快照**（初始 id、初始值）→ 直接读，甚至解构，没问题
4. **要派生且想缓存** → `computed(() => …)`；只是每次算一下 → 闭包就够
5. **事件回调不是响应式**：`onPress={() => …}` 是"按下时调用"，跟依赖追踪无关

## 四个坑

```tsx
// 1. 函数体里读 props，值冻住
const label = props.label;                       // 快照

// 2. 函数体里算好 class 字符串
const parts = button({ variant: props.variant }); // 快照
// 正确
const parts = () => button({ variant: props.variant });

// 3. 解构 props 又转发
const { label, ...rest } = props;                // 全部冻住 + rest 也是死的
// 正确
const [own, rest] = split(props, ["label"]);

// 4. 在函数体里读 signal 当"当前值"
const n = count();                               // 快照
// 正确：effect(() => …) 或写在 JSX 里
```

## 换个角度：为什么 build 会警告

`warn Button takes its props apart …` 不是风格建议，是**在提醒你线断了**。
NSH 的检查器知道哪些写法会断链，所以能在编译期喊出来——React 里同样的错误（闭包捕获旧值）要到运行时才表现成"数据不更新"。

## 写起来其实更像普通函数

日常 90% 的代码跟 React 长得一样：

```tsx
<View class="p-4">
  <Text class="text-sm">{props.title}</Text>
  <Button onPress={() => save(props.id)} />
</View>
```

只有当你**自己要算一个值**时才需要选择：值（快照）还是闭包（接线）。
