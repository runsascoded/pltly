# pltly improvements from crashes/www migration

Improvements identified while migrating [crashes/www] from local plotly infrastructure to pltly.

## 1. CSS-var-based theming

### Problem
pltly's `useTheme` returns hardcoded `PlotTheme` objects (`DARK_THEME` / `LIGHT_THEME`). Host apps with their own design systems define theme colors via CSS custom properties (e.g. `--plot-grid`, `--text-primary`). Using pltly's hardcoded colors creates a visual mismatch.

### Concrete example (crashes/www)

| Property | crashes CSS var (dark) | pltly DARK_THEME |
|----------|----------------------|------------------|
| grid | `#666666` (neutral gray) | `#3a3a5a` (purple-tinted) |
| font | `#e0e0e0` | `#e4e4e4` |
| bg | `#1a1a1a` | `#1a1a2e` |
| annBg | `#2d2d2d` | `rgba(26, 26, 46, 0.8)` |

### Proposed API

Allow `useTheme` to accept a CSS-var mapping:

```ts
const { isDark, theme } = useTheme({
  cssVars: {
    grid: '--plot-grid',
    font: '--text-primary',
    annBg: '--bg-secondary',
  },
  // bg always transparent for this app
  overrides: { bg: 'transparent' },
})
```

When `cssVars` is provided, `useTheme` reads those CSS variables from `getComputedStyle(document.documentElement)` instead of using hardcoded values. Falls back to `DARK_THEME`/`LIGHT_THEME` values when a CSS var is empty/unset.

Alternatively, accept a full `PlotTheme` override:
```ts
const { isDark, theme } = useTheme({ dark: myDarkTheme, light: myLightTheme })
```

## 2. Hover dismiss hook (`usePlotlyHoverDismiss`)

### Problem
Plotly tooltips persist after the user clicks outside the plot area. Standard tooltip behavior is to dismiss on outside click.

### Current implementation (crashes/www)
`usePlotlyHoverDismiss(containerRef)` returns a `setup` function called in `onInitialized`/`onUpdate`. It:
- Finds `.js-plotly-plot` within the container
- Listens for `touchend`/`mouseup` on `document`
- If click target is outside `.nsewdrag` (plot area) and `.hoverlayer`, dismisses hover via `Plotly.Fx.unhover()` or direct DOM cleanup
- Cleans up listeners on unmount

### Proposed API
```ts
import { usePlotlyHoverDismiss } from 'pltly'

const containerRef = useRef<HTMLDivElement>(null)
const hoverDismiss = usePlotlyHoverDismiss(containerRef)

// In PlotlyComponent callbacks:
onInitialized={() => hoverDismiss()}
onUpdate={() => hoverDismiss()}
```

Or integrate into pltly's `Plot` component as a default behavior (opt-out via prop).

## 3. `fadeColor` opacity parameter

### Problem
pltly's `fadeColor(hex)` uses HSL desaturation (saturation→30%, lightness→50%). Some use cases benefit from RGBA opacity-based fading instead, which preserves the original color but makes it translucent.

### Use case (crashes/www)
`YtdDeathsPlot` had a user-configurable opacity slider (0.1–1.0) controlling how faded inactive traces appear. Dense line charts benefit from adjustable fade since HSL desaturation can make lines too similar.

### Proposed API
```ts
// Current (no change):
fadeColor('#ff0000')  // HSL desaturation (default)

// New optional parameter:
fadeColor('#ff0000', { opacity: 0.35 })  // RGBA-based: rgba(255, 0, 0, 0.35)
fadeColor('#ff0000', { opacity: 0.7 })   // RGBA-based: rgba(255, 0, 0, 0.7)
```

When `opacity` is provided, return `rgba(r, g, b, opacity)` instead of HSL-desaturated hex. This is a non-breaking addition.

[crashes/www]: https://github.com/neighbor-ryan/nj-crashes
