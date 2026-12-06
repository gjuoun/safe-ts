# 03 · 一条链：nsh.json → bigface.json → Tokens → class

## 1. 打包时：nsh.json 读进来

`crates/nsh-bundler/src/bundle.rs`

- `theme_json(dir, config)`：`"theme"` 是**字符串**就按相对 nsh.json 的路径读文件（`./bigface.json`），
  是**对象**就直接用。两者都变成一段 JSON 文本
- `nsh_base::Theme::from_json_lenient(&json)`（`crates/nsh-base/src/theme.rs`）：
  以 `default-theme.json`（shadcn neutral）为底，按 shadcn 的 `cssVars` 合并 ——
  `theme` 段进两种外观、`light` 进浅色、`dark` 进深色（没写的键继承 light）
- 每个名字变成一个 `AdaptiveColor { light, dark }`；不是颜色的值（阴影、字距）被丢掉，
  进 `ignored` 列表，bundler 打 `warn` —— 这就是"主题写错了会提示"的地方
- 结果 `.into_tokens()` → `Tokens`：`colors: name → AdaptiveColor`、`numbers`、`fonts`
- `"tailwind"` 走另一条：`nsh_core::tailwind::Theme::from_json_lenient`，在 Tailwind 4
  默认刻度上扩 colors / spacing / radius / fontSize …
- 两样都塞进 `plugin::ThemeSetup`，编进 bundle（`setup.ui` 是主题 JSON 原文）

## 2. 运行时：class 字符串变成规则

`crates/nsh-core/src/tailwind/mod.rs`

1. `ClassTokens::new(&tokens)` —— token 表变成 class 侧的三张表：colors / numbers / fonts
2. `parse_token` 先切变体（`active:` `dark:` `md:` …），然后问一句
   **`theme.tokens().replaces(utility)`** —— 这个 utility 的名字是不是一个 token？
3. 是 → `themed()`：`tokens.substitute(utility, false)` 和 `(…, true)`，
   把 token 名换成浅色值和深色值。**两个值不同就产出两条同 rank 的规则。**
   所以 `bg-primary` 在原生侧就是「浅色规则 + 深色规则」，切换外观不跑 JS、不重解析
4. 不是 token → `utilities::parse(theme, utility)`，走 Tailwind 刻度（`bg-zinc-800`、`p-4`）
5. **优先级**：`replaces()` 之前先看 Tailwind 那张表，所以 `"tailwind".colors` 里的同名色赢 ——
   这也是"别拿 `primary` 当自定义色名"的原因
6. **依赖**：解析出的类记一个 `deps::THEME` 位。宿主运行时换主题 → `set_tokens` 只让带这一位的类
   重新解析；`same_names()` 判断是"只改了值"还是"改了名字"，前者返回具体哪些类要重来
7. `rounded-(--radius)` 这种 `(--name)` 形式走的是**同一张表**的 `numbers`

## 3. tailwind.css：nsh 从来不读

它只服务 VS Code 的 Tailwind IntelliSense —— 插件必须先找到一棵真实 Tailwind 工程才激活。
所以 `scripts/gen-tailwind-css.ts` 把同一份 `bigface.json` 摊成：

- `:root { --primary: … }` / `.dark { --primary: … }` —— 值
- `@theme inline { --color-primary: var(--primary) }` —— 名字，插件靠它补全 `bg-primary`

改主题后重跑生成器，三者（nsh.json / bigface.json / tailwind.css）才对齐。
镜像错了不影响运行，只影响补全。

## 4. 校验：build 时的 warn 用的是同一套解析器

`crates/nsh-bundler/src/classes.rs` 用 `nsh_core::tailwind::{Theme, parse}` ——
和运行时**同一份代码**，扫 JSX 里静态的 `class` / `classList`，报
`warn App.tsx:6:199: unknown class \`bg-nope-500\`` 带行列号。

所以：编辑器补全和 build 校验是两套实现，**build 那套是权威**，因为它和渲染用的是同一个 parser + 同一个 token 表。

## 一张图

```
nsh.json ──"theme": "./bigface.json"──▶ theme_json() ──▶ Theme::from_json_lenient
                                          (default-theme.json 打底)
                                                    │
                                          Tokens { colors: name→{light,dark}, numbers, fonts }
                                                    │
nsh.json ──"tailwind": {...}──▶ tailwind::Theme ────┤
                                                    ▼
                                        ClassTokens（class 侧的表）
                                                    │
              class="bg-primary" ──parse_token──▶ replaces()? ─是─▶ themed() ─▶ 两条规则
                                                    │                        (light / dark)
                                                    否
                                                    ▼
                                            utilities::parse ──▶ 一条规则

tailwind.css ──▶ VS Code 插件（nsh 不读）
```
