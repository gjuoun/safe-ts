# 05 · 官方怎么写组件（以及我们该不该自己造）

参考实现：`longbridge/nsh` 的 `examples/nsh-gallery-ui`（Apache-2.0，可以抄）。
它被 gallery 和官网 demo 共用，是这个仓库自己维护的 UI 层。

## 四层，不是一层

| 文件 | 是什么 |
|---|---|
| `theme.json` | 两个 app 共用的设计 token（shadcn cssVars + 几个额外：`hover` `scrim` `track` `knob` `raised`） |
| `theme.ts` | 把 token 读成**响应式样式值**：`colors.*` `radius.*` `finish.*` `focusRing` `hovered` `motion` `toneTint`；类型 `Live<T> = T | (() => T)` |
| `look/*.ts`（18 个） | **纯函数返回 `ViewStyle` / `TextStyle`**，不是 class 字符串 |
| `index.tsx`（24 个组件） | 薄壳：把 look 展开到 `nsh/base` 的组件上 |

`look/` 的模块：button、field、listbox、choice、tabs、menu、overlay、surface、meter、
disclosure、nav、plot、workspace、color、tool、switch、switch-geometry、press。

## 最值得抄的一点：他们也不解构 props

```tsx
export function Button(props: { label: string; size?: ButtonSize; onPress: () => void; … }) {
  const options: ButtonLookOptions = {
    size: () => props.size,
    selected: () => props.selected,
    disabled: () => props.disabled,
    style: () => (props.flex === undefined ? undefined : { flex: props.flex }),
  };
  const variant = () => props.variant ?? "primary";
  const look = buttonLook(variant, options);
  …
}
```

`Live<T>` 让 look 接受「值或 getter」，所以他们把 props **包成闭包**传进去。
`split` 只在需要把剩余 props 转发给子元素时用（`docs/jsx-and-components.md` 里的 `Field`）。

结论：我们的 `split` 写法没错，但**不解构也能读 props** 时没必要用它。

## 我们这种（class 字符串 + tv）

优势：

- 写得快，shadcn 的 class 几乎能直接搬
- 一个 tv 配置管多部件
- 心智成本低，Tailwind 直觉通用

劣势：

- **动态 class 逃过 build 的 `unknown class` 校验**（实测：写在 cva/tv 配置里不报，写在 `class="…"` 里才报）
- 字符串要在运行时解析（有缓存，但仍是字符串）
- **算不出几何**：gallery 的按钮高 24 / 28 / 34pt，触屏 36 / 40 / 48 —— 这类「数字」class 表达不了
- 平台自适应难写（`platform.desktop` 两套尺寸）
- tv lite 给 bundle 加 53KB

## 官方这种（style 对象）

优势：类型检查、几何可算、平台自适应、零字符串解析、`Live<T>` 天然响应式
劣势：啰嗦、不能复用 Tailwind class、要熟悉 style 键名

## 要不要把所有组件做一遍

- **行为**：`nsh/base` 有 **81 个**组件（Button … DataTable … DiffView … DockArea … RichEditor），
  全都没有外观，但行为、无障碍、键盘、平台细节都是现成的
- **外观**：不用从零。`examples/nsh-gallery-ui` 覆盖了几乎所有组件的 look，Apache-2.0 可抄
- **社区**：nshm 可以从 crates.io / GitHub 装（`nsh add acme-ui`）

## 建议

1. 架构照 gallery：`theme.ts` + `look/*.ts` + 薄组件，**不要**长成一个 tv 组件库
2. Bigface 的差异只在 `theme.ts` 的取值（从 `token()` 读）和 token 表；look 里的几何、动效、
   状态反馈可以原样沿用
3. 现在的 4 个组件（tv 版）留着当语法样本，不往上加
