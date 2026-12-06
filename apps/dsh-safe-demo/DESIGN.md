# dsh-safe-demo — design standards

The app's own design system, above `nsh/base` (which has behavior and no look). Every screen is
composed from `src/ui`; `src/ui` draws only with theme tokens.

## Tokens

**Color** — semantic roles only, from `bigface.json`: `bg-background`, `text-foreground`,
`bg-card` / `text-card-foreground`, `border-border`, `text-muted-foreground`, `bg-primary` /
`text-primary-foreground`, `bg-accent`, `text-destructive`, `ring-ring`, and the `theme-*`
extras (`theme-green`, `theme-yellow`, `theme-blue`). No raw hex, no palette class
(`bg-blue-500`), no `style={{ color }}` outside a theme definition; a role the app lacks is
added to the theme first.

**Radius** — `rounded-(--radius)` for controls and cards; `rounded-full` for badges and the
switch; nothing else.

**Type** — `text-2xl` page title, `text-base` section title and control label, `text-sm` body,
`text-xs` metadata/error/hint. Weights: `font-semibold` for titles and labels, regular for
body. Never a raw `fontSize`.

**Spacing** — 4 pt steps: screen padding `p-4`, section gap `gap-6`, group gap `gap-3`,
row padding `px-4 py-3`, control inner `px-4 py-2.5`. Lists and forms use the same values so
rows line up across screens.

**Density and targets** — desktop and web share one compact design (pointer targets ≥ 24 pt,
visible focus); touch targets are ≥ 44 pt tall (list rows 48, `size="md"` buttons 44). A phone
gets the same controls, never a second set.

**Icons** — one family, the app's own 20 pt stroke SVGs in `src/ui/icons/*.svg`, drawn only
through `src/ui/icon.tsx` (`name` + `size` + `tone`), tinted from `token()`. Never a glyph
(`▾ › ✕`) or an emoji as an icon.

## Motion tokens

| Token | Value | Used for |
|---|---|---|
| `motion-fast` | 120 ms, `ease-out` | press feedback, hover wash, error line in |
| `motion-base` | 180 ms, `ease-in-out` | control state change, AsyncView cross-fade, popup in |
| `motion-slow` | 240 ms, `ease-in-out` | page enter/exit, layout reflow, row insert |
| `motion-press` | `scale(0.97)` | any pressed control or row |
| `motion-lift` | `translate-y 4 pt` | pull-to-refresh indicator |
| `motion-spring` | `spring(320, 26)` | switch thumb, refresh indicator settle |

**Reduced motion** — `reduceMotion()` (or `motion-reduce:`) turns every transition into an
instant change, and `LayoutAnimation.configureNext` is skipped. A screen may not be built so
that its only change is an instant swap.

## Screens — motion inventory

### Catalog (`src/pages/list.tsx`)

1. First load (or the first launch creating the board) → the AsyncView spinner and label fade
   in, `motion-fast`, opacity.
2. Refresh over existing rows → rows cross-fade rather than flash, `motion-base`, opacity.
3. Pull to refresh → indicator lifts `motion-lift` and settles with `motion-spring`.
4. Row press → `active:` wash (`bg-accent`) and `motion-press` scale.
5. Row press → product → `NavPage animation="default"` (system slide; instant under reduced motion).
6. Failure → error block fades in with Retry, `motion-fast`; Retry spins the spinner again.

### Product (`src/pages/detail.tsx`)

1. Enter and leave → stack animation from `NavPage`.
2. Render from the cached catalog → no motion: the cache hit paints the final frame at once.
3. "Edit name" → the draft input fades in under the name, `motion-base`, opacity.
4. Save → button `motion-press`; the optimistic name in the catalog reflows with
   `LayoutAnimation.configureNext(Presets.easeInEaseOut)` on the way back.
5. Failure → the error line fades in and the name reverts in one frame, `motion-fast`.

### New product (`src/pages/form.tsx`)

1. Field focus → ring appears, `motion-fast`, colors.
2. Blur with an invalid value → border turns `destructive` and the error line fades in,
   `motion-fast`.
3. Blur with a valid value → the ok line fades in, `motion-fast`, `theme-green`.
4. Category select press → popup grows from the trigger (desktop) or slides up (phone),
   `motion-base`.
5. Submit pending → label swaps to "Publishing…" and the button dims, `motion-base`.
6. Success → pop back with the stack animation; the catalog refetches and the new product
   appears with `motion-slow` via `LayoutAnimation`.
7. Rejected by the server → the server error line fades in above the button, draft kept,
   `motion-fast`.

### Settings (`src/pages/settings.tsx`)

1. Appearance select press → the popup grows from the trigger (desktop) or slides up as a
   sheet (phone), `motion-base`.
2. Choosing an appearance → the whole surface's colors interpolate (`transition-colors`,
   `motion-base`).
3. Counter press → `motion-press` on the button, the number changes at once (no count-up).
4. Switch → the thumb slides with `motion-spring` (`transition-transform`, `checked:translate-x-*`).
5. Persisting a change → no motion: a save is not an event the user waits for.