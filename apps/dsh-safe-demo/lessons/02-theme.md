# 02 · 主题从哪来，改到哪一层

## 三层，从下往上

| 层 | 是什么 | 在哪改 |
|---|---|---|
| 引擎 | 原生 view 的属性：background、borderWidth、cornerRadius、fontSize、padding… | 不改。class 和 style 都编译到这层 |
| Tailwind | utility 名 + 数值刻度（色板、spacing、radius、fontSize、shadow…） | `nsh.json` 的 `"tailwind"` |
| 设计 token | 语义名 → 颜色/长度，light + dark 双值 | `nsh.json` 的 `"theme"`（shadcn cssVars） |

一个 class 可能命中不同层，看名字就知道：

- `bg-primary` —— token 层。随外观切，宿主可覆盖
- `bg-zinc-800` —— Tailwind 默认色板。固定值
- `bg-brand-500` —— 你自己加在 Tailwind 层的色
- `bg-[#7c3aed]` —— 任意值，谁都不查

优先级：`"tailwind".colors` 里有同名色时 Tailwind 赢，所以别用 `primary` 这种名字去覆盖 token。

## 每个旋钮的粒度

| 想改 | 旋钮 | 粒度 |
|---|---|---|
| 语义色 | `theme.cssVars.light` / `.dark` 的 30 个 token | 每 token × 两外观；值是任意 CSS 颜色，可 `var(--other)`、`color-mix()` |
| 色板 | `"tailwind".colors` | 任意名字 + 任意阶：`{"brand": {"50": …, "DEFAULT": …}}` |
| 间距 | `"tailwind".spacing` | **只有一个数**：每步多少 pt（默认 4）。不能单独改 `p-4`，要精确值写 `p-[18px]` |
| rem | `"tailwind".rem` | 一个数：arbitrary 值里 1rem 等于多少 pt（默认 16） |
| 圆角 | token `--radius` + `"tailwind".radius` 刻度 | token 一个值；刻度任意命名（`rounded-card`） |
| 字体族 | `"tailwind".fontFamily` + token `font-sans` / `font-mono` | 系统族名，或导入字体的名字 |
| 字号/字重/行高/字距 | `"tailwind"` 的 fontSize / fontWeight / leading / tracking | 任意命名刻度 |
| 阴影 | `"tailwind"` 的 shadow / insetShadow / dropShadow | CSS `box-shadow` 字符串 |
| 断点 | `"tailwind".breakpoints` | 任意命名，单位 pt |
| 动效曲线 | `"tailwind".ease` | cubic-bezier 四个数 |
| 一次性 | class 里任意值 | `bg-[#7c3aed]` `p-[13px]` `w-[42%]` |

## 做不到的

- **没有样式表。** 不能写 `.css` 定义 `--foo`、不能写选择器
- **token 层只收颜色和长度/数字（和字体族）。** 阴影、字距这类会被丢掉，只能走 `"tailwind"`
- **没有媒体查询、伪元素、层叠、继承。** 状态靠变体：`active:` `focus:` `disabled:` `dark:` `group-active:` 加断点前缀
- **主题在 build 时编进 bundle**，第一帧前应用。运行时变主题只发生在宿主注入 overrides 时

## Bigface 能不能落进来

能，而且形状是对齐的：`themes/tokens` 已经是「角色 → 解析后 hex + 语义 intent」，
NSH 的 `theme` 就是「语义名 → 颜色 × 两种外观」。中间是一次纯映射：

| Bigface | NSH token |
|---|---|
| `bg` | `background` |
| `panel` | `card`、`popover` |
| `fg` | `foreground`、`card-foreground`、`popover-foreground` |
| `fgDim` | `muted-foreground` |
| `border` | `border`、`input` |
| `highlight` | `accent`、`secondary`（背景） |
| `blue` `cyan` `lightBlue` `paleBlue` `green` `yellow` `burntOrange` `purple` | Tailwind 色板（`brand-*` 或原名）+ 需要时自定义 token |
| `semantic.status.*` `diff.*` `git.*` `link` | 自定义 token：`--success` `--danger` `--warning` `--info` `--link` |

`themes/tokens/bigface.json` 里的 `semantic` 表正好补上 shadcn 缺的那一层，
变成 token 后 `text-success`、`border-danger`、`bg-up/30` 直接能用。

**正确的位置是给 bigface-theme 加一个 target**，不是手写一份 theme.json：

```
src/generators/nsh.ts   // files(p) → { "bigface.json": 主题, "nsh.json": tailwind 片段 }
src/targets.ts          // 加一行 nsh
```

`bun run themes` 之后 `themes/nsh/` 里就是能直接 `"theme": "./bigface.json"` 的文件。
palette 仍是唯一真源，NSH 只是又一个 port，和 vscode / zed / obsidian 平级。

两个前提要接受：

1. **Bigface 是 dark-first。** NSH token 要 light + dark 两份，`palette/bigface-light.json` 正好有。
2. **工具层的个性推不出来。** 间距、圆角刻度、阴影、动效这些不属于 palette，
   得单独在 `nsh.json` 的 `"tailwind"` 里定一套 Bigface 的手感，palette 只能给颜色。
