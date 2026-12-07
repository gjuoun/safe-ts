# 01 · hello world

```
nsh init 01-hello --template ts
nsh run 01-hello        # 起窗口，热更新
nsh test                # headless 跑 *.test.tsx
nsh check               # TS 7 原生类型检查
```

## 三层结构

```
你的 TSX          →  QuickJS 里跑（web 上是浏览器自己的 JS 引擎）
nsh 引擎          →  Rust：响应式图、flexbox/grid 布局、文字排版、渲染批次
宿主 host         →  AppKit / UIKit / GTK4 / Win32+Direct2D / ratatui / HTML+CSS
```

关键点：**你的代码不是"描述一棵树让 React 去 diff"**。引擎自己有一张原生响应式图，
signal 变了直接改对应的原生 view 属性。没有虚拟 DOM，没有 reconciler。

## 五个文件

| 文件 | 作用 |
|---|---|
| `App.tsx` | 入口模块，`mount` 渲染 |
| `test/App.test.tsx` | `nsh test` 的用例（测试都在 `test/`） |
| `nsh.json` | name / id / version / build，打包元数据 |
| `tsconfig.json` | extends `.nsh/tsconfig.json`，把 `nsh` 解析到 `.nsh/types` |
| `.nsh/types/` | 自动生成的声明，编辑器补全靠它（`.gitignore` 里） |

## 逐行读 App.tsx

```tsx
import { mount, signal, Text, View } from "nsh";

function App() {
  const count = signal(0);
  return (
    <View class="flex-1 ... items-center justify-center gap-4 bg-background">
      <Text class="text-3xl font-semibold text-foreground">{count()}</Text>
      <View
        onPress={() => count.update((c) => c + 1)}
        role="button"
        class="rounded-(--radius) bg-primary px-5 py-3 active:bg-primary/90"
      >
        <Text class="text-lg text-primary-foreground">Tap</Text>
      </View>
    </View>
  );
}

mount(App);
```

- `nsh` 是**核心模块**：signal 等响应式原语 + 宿主元素。由原生 runtime 提供，不进 bundle。
  组件库在 `nsh/base`（Button、Dialog、DataTable…几十个）。
- `signal(0)` 返回一个**可调用对象**：`count()` 读，`count.update(c => c+1)` 写，`count.set(5)` 直接写。
- `class` 是**真的 Tailwind**，但在编译期解析成原生样式，不是 CSS 文件。
  所以 `bg-background` / `text-foreground` / `bg-primary` 这些语义色来自主题，
  `rounded-(--radius)` 是 CSS 变量语法，`active:` 是按下态变体。
- `onPress` 而不是 `onClick`：没有 DOM 事件，是原生手势/指针。
- `role="button"`：喂给 VoiceOver / TalkBack。
- `mount(App)`：把根组件挂上。桌面端要多窗口才用 `nsh/desktop` 的 `Window` 包一层。

## 和 React 的三个关键差异

1. **组件函数只跑一次。** 没有 re-render。`{count()}` 这个调用在初次渲染时被记进响应式图，
   之后 `count` 变，引擎只更新那个 Text 的内容。
2. **没有 hooks。** 不需要 `useState`/`useEffect`/`useMemo`，也没有依赖数组和闭包陷阱。
   状态就是普通变量，作用域就是组件作用域。
3. **没有 key/diff。** 列表用 `<Each>` 显式按 key 复用行，条件用 `<If>`，不用三元里塞假节点。

## 练习

1. 把 `signal(0)` 改成 `signal(100)`，看窗口里数字变化（保存即热更新，不用重跑）。
2. 加一个按钮把计数清零。
3. 把 `text-3xl` 改成 `text-6xl`，观察 `nsh test` 还过不过（`app.texts()` 只读文字，样式不影响）。
4. 改 `test/App.test.tsx`，加一条断言：点 3 次后是 "3"。
