# pltly improvements — crashes/www round 2

Follow-up from [crashes-migration-improvements] (now in `done/`). These are concrete improvements identified after completing the full migration of [crashes/www] to pltly.

## 1. Transparent background by default

### Problem
Both crashes/www and awair use `paper_bgcolor: 'transparent'` / `plot_bgcolor: 'transparent'` so the host app's background shows through. This is the common case — most apps embedding plots already have a styled page background. pltly's `themedLayout()` currently sets `bg` to opaque colors (`#1a1a2e` dark, `#ffffff` light).

### Proposed change
Make `themedLayout()` use `'transparent'` for both `paper_bgcolor` and `plot_bgcolor` by default. The theme's `bg` field becomes a fallback/reference color (e.g. for hover labels), not the actual plot background.

```ts
export function themedLayout(theme: PlotTheme): Partial<Layout> {
  return {
    paper_bgcolor: 'transparent',
    plot_bgcolor: 'transparent',
    font: { color: theme.font },
    xaxis: { gridcolor: theme.grid, linecolor: theme.grid },
    yaxis: { gridcolor: theme.grid, linecolor: theme.grid },
  }
}
```

Apps that want opaque bg can override via `layout={{ paper_bgcolor: theme.bg }}`.

## 2. `Plot` component: use `usePlotlyHoverDismiss`

### Problem
pltly exports `usePlotlyHoverDismiss` but its own `Plot` component doesn't use it. Every consumer has to wire it up manually.

### Proposed change
Wire `usePlotlyHoverDismiss` into `Plot`, with opt-out:

```ts
export interface PlotProps {
  // ...existing props...
  /** Disable hover dismiss on outside click (default: false) */
  disableHoverDismiss?: boolean
}
```

## 3. `Plot` component: lazy-load `react-plotly.js`

### Problem
pltly's `Plot` uses `require('react-plotly.js')` synchronously. This bundles react-plotly.js eagerly. crashes/www uses `React.lazy(() => import('react-plotly.js'))` + `Suspense`, which is better for code splitting and initial load time.

### Proposed change
Switch to lazy loading with a loading state:

```tsx
const PlotComponent = lazy(() => import('react-plotly.js'))

// In render:
<Suspense fallback={<div style={{ height, opacity: 0.5 }}>Loading...</div>}>
  <PlotComponent ... />
</Suspense>
```

## 4. `Plot` component: touch/selection prevention

### Problem
crashes/www's PlotWrapper has CSS that prevents unwanted mobile behaviors:
```css
WebkitTouchCallout: 'none'
WebkitUserSelect: 'none'
userSelect: 'none'
WebkitTapHighlightColor: 'transparent'
```
Plus `onContextMenu={e => e.preventDefault()}` to block long-press context menus on mobile. pltly's `Plot` doesn't include these.

### Proposed change
Add these styles to `Plot`'s container div by default (they're almost always wanted on interactive charts). Could be gated behind the existing `disableMobileFix` flag.

## 5. Colorscale utilities

### Problem
Multi-trace plots need consistent color assignment. crashes/www has a self-contained colorscales module (132 lines) with:
- Types: `ColorStop`, `ColorScale`, `ColorScaleName`
- Utilities: `hexToRgb`, `rgbToHex`, `lerpColor`, `getColorAt`, `getColors`
- 5 dark-mode-adjusted scales: Inferno, Viridis, Plasma, Grayscale, Blue→Orange

These are generic and useful for any multi-series plot.

### Proposed API
```ts
import { getColorAt, getColors, INFERNO, VIRIDIS } from 'pltly'

// Get a single color at position t ∈ [0, 1]
getColorAt(INFERNO, 0.5)  // '#cc4778'

// Get n evenly-spaced colors
getColors(VIRIDIS, 10)  // ['#7c71c0', ..., '#c8e630']
```

Export from `pltly/plotly` subpath (alongside `fadeColor`, `themedLayout`).

### Source
Lift from `crashes/www/src/lib/colorscales.ts` (132 lines, zero dependencies, fully self-contained).

## 6. `lightenColor` utility

### Problem
crashes/www has a local `lightenColor(hex, factor?)` that blends a color toward white. Used for 12-month moving average lines that should be lighter than their parent trace. This is different from `fadeColor` (which desaturates via HSL).

### Proposed API
```ts
import { lightenColor } from 'pltly'

lightenColor('#b84090')             // blend 40% toward white (default)
lightenColor('#b84090', 0.6)        // blend 60% toward white
```

Small utility (~10 lines), lives alongside `fadeColor` in `plotly/fade.ts` or a new `plotly/color.ts`.

## 7. CSS-var theme overrides (from previous spec)

### Problem
(Carried forward from [crashes-migration-improvements].) pltly's themes use hardcoded hex colors. Host apps with CSS custom properties (e.g. `--plot-grid`, `--text-primary`) need a way to feed those into the theme.

### Proposed API
```ts
const { isDark, theme } = useTheme({
  overrides: {
    grid: 'var(--plot-grid)',       // CSS var reference
    font: 'var(--text-primary)',
    bg: 'transparent',              // literal override
  },
})
```

When `overrides` are provided, they replace the corresponding `PlotTheme` fields. The consumer is responsible for providing valid CSS values (vars, hex, etc.). This is simpler than the CSS-var-reading approach in the previous spec — just let the consumer pass whatever strings they want.

## 8. `displayModeBar: false` as default config

### Problem
pltly's `Plot` defaults to `{ responsive: true }` for config. Almost every consumer also wants `displayModeBar: false` (the floating toolbar is rarely useful in embedded dashboards and gets in the way).

### Proposed change
Add `displayModeBar: false` to the base config in `Plot`:
```ts
const base: Partial<Config> = { responsive: true, displayModeBar: false }
```

Consumers can override with `config={{ displayModeBar: true }}` if needed.

## Priority

| # | Item | Effort | Impact |
|---|------|--------|--------|
| 1 | Transparent bg default | S | High — affects every consumer |
| 2 | Hover dismiss in Plot | S | High — every consumer needs this |
| 3 | Lazy-load RPJS | M | High — bundle size |
| 4 | Touch/selection prevention | S | Medium — mobile UX |
| 5 | Colorscales | S | Medium — multi-trace plots |
| 6 | `lightenColor` | XS | Low — niche |
| 7 | CSS-var theme overrides | M | Medium — design-system apps |
| 8 | `displayModeBar: false` | XS | Medium — almost always wanted |

Items 1, 2, 4, 5, 8 are small and independent — good for a single commit each.

[crashes/www]: https://github.com/neighbor-ryan/nj-crashes
[crashes-migration-improvements]: specs/done/crashes-migration-improvements.md
