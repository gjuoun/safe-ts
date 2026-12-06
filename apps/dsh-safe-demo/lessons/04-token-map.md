# 04 · bigface.json 里的 token（对齐 sites 的 bigface-shadcn-ui）

真源是 `sites/packages/bigface-shadcn-ui/src/styles/styles.css` —— shadcn 的 32 个 role 加
Bigface 的 14 个 `--theme-*` 调色板色。这个文件由 bigface-theme 的 `nsh` target 生成，一个值都不手写。

## A. shadcn 的 32 个 role

| role | 取自 | light | dark |
|---|---|---|---|
| `background` | bg | `#f8f8f0` | `#252925` |
| `foreground` | fg | `#2f332f` | `#e8e9e1` |
| `card` | panel | `#edede5` | `#2d312d` |
| `card-foreground` | fg | `#2f332f` | `#e8e9e1` |
| `popover` | panel | `#edede5` | `#2d312d` |
| `popover-foreground` | fg | `#2f332f` | `#e8e9e1` |
| `primary` | blue | `#0076c2` | `#00b0ff` |
| `primary-foreground` | bg | `#f8f8f0` | `#252925` |
| `secondary` | panel | `#edede5` | `#2d312d` |
| `secondary-foreground` | fg | `#2f332f` | `#e8e9e1` |
| `muted` | panel | `#edede5` | `#2d312d` |
| `muted-foreground` | fgDim | `#70736e` | `#8c8f89` |
| `accent` | panel | `#edede5` | `#2d312d` |
| `accent-foreground` | fg | `#2f332f` | `#e8e9e1` |
| `destructive` | burntOrange | `#d53600` | `#fc5d23` |
| `border` | border | `#d9dad2` | `#3c403c` |
| `input` | border | `#d9dad2` | `#3c403c` |
| `ring` | blue | `#0076c2` | `#00b0ff` |
| `chart-1` | blue | `#0076c2` | `#00b0ff` |
| `chart-2` | lightBlue | `#0079b1` | `#40c4ff` |
| `chart-3` | paleBlue | `#4a788d` | `#b3e5fc` |
| `chart-4` | cyan | `#007d92` | `#66d9ef` |
| `chart-5` | green | `#008500` | `#00c853` |
| `sidebar` | panel | `#edede5` | `#2d312d` |
| `sidebar-foreground` | fg | `#2f332f` | `#e8e9e1` |
| `sidebar-primary` | blue | `#0076c2` | `#00b0ff` |
| `sidebar-primary-foreground` | bg | `#f8f8f0` | `#252925` |
| `sidebar-accent` | panel | `#edede5` | `#2d312d` |
| `sidebar-accent-foreground` | fg | `#2f332f` | `#e8e9e1` |
| `sidebar-border` | border | `#d9dad2` | `#3c403c` |
| `sidebar-ring` | blue | `#0076c2` | `#00b0ff` |
| `yellow` | yellow | `#ab6d00` | `#ffeb3b` |

## B. 调色板：14 个 `theme-*`

名字和 web 侧的 `--theme-*` 一致，所以 `bg-theme-blue` 在两边是同一个色。

| token | light | dark |
|---|---|---|
| `theme-bg` | `#f8f8f0` | `#252925` |
| `theme-panel` | `#edede5` | `#2d312d` |
| `theme-fg` | `#2f332f` | `#e8e9e1` |
| `theme-fg-dim` | `#70736e` | `#8c8f89` |
| `theme-border` | `#d9dad2` | `#3c403c` |
| `theme-highlight` | `#c7c9c1` | `#4b4e49` |
| `theme-blue` | `#0076c2` | `#00b0ff` |
| `theme-light-blue` | `#0079b1` | `#40c4ff` |
| `theme-pale-blue` | `#4a788d` | `#b3e5fc` |
| `theme-cyan` | `#007d92` | `#66d9ef` |
| `theme-green` | `#008500` | `#00c853` |
| `theme-yellow` | `#ab6d00` | `#ffeb3b` |
| `theme-burnt-orange` | `#d53600` | `#fc5d23` |
| `theme-purple` | `#8758d3` | `#ae81ff` |

## 和旧版（packages/ui）的差异

旧映射有 9 处不同，已按 sites 新版改掉：

- `card` `popover` `sidebar` `secondary` `muted` `accent` `sidebar-accent`：highlight/border 改成 **panel**
- `chart-3` `chart-4` `chart-5`：yellow/burntOrange/purple 改成 **paleBlue/cyan/green**（2026-10-27 重选）

## 删掉的五个自定义 token

之前自己加了 `success` `info` `warning` `danger` `link`，sites 那边没有，已删除。
状态色现在这样写：

- 成功 → `text-theme-green` / `bg-theme-green/15`
- 警告 → `text-theme-yellow` / `bg-theme-yellow/15`
- 危险 → `text-destructive` / `bg-destructive/15`
- 信息 → `text-theme-blue` / `bg-theme-blue/15`

## 数量

32 个 role + 14 个调色板 = **46 个 token**，两种外观各一份。
