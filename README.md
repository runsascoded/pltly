# pltly

react-plotly.js wrapper — mobile scroll fix, responsive sizing, dark/light themes, legend interactions.

## Why

[react-plotly.js] has poor mobile UX out of the box:
- **Touch scroll captured as zoom/pan**: Plotly's `touchstart` handler calls `preventDefault()`, blocking native page scroll ([#2844], [#3252])
- **No responsive sizing**: Bubbles, fonts, margins, ticks don't adapt to viewport width
- **Legend unusable on small screens**: No hover-highlight, no solo/unsolo
- **No theme support**: No built-in dark/light mode awareness

`pltly` fixes all of these, and also includes aggregation/smoothing algorithms for large timeseries datasets.

## Install

```bash
pnpm add pltly plotly.js react-plotly.js
```

For smaller bundle size, use [`plotly.js-basic-dist`] instead of `plotly.js` — it includes scatter/line/bar/pie (≈1MB vs ≈3.5MB minified).

## Quick Start

Drop-in `<Plot>` component with all fixes applied automatically:

```tsx
import { Plot } from 'pltly/react'

<Plot
  data={[{ x: [1, 2, 3], y: [4, 5, 6], type: 'scatter' }]}
  layout={{ title: { text: 'My Plot' } }}
/>
```

This automatically applies:
- Mobile scroll fix (`dragmode: false` + `fixedrange` on touch devices)
- Dark/light theme detection (via `data-theme` attribute or `prefers-color-scheme`)
- Legend hover highlight with color fading
- Click-to-solo traces

All features can be individually disabled:

```tsx
<Plot
  data={traces}
  layout={layout}
  disableMobileFix
  disableTheme
  disableLegendHover
  disableSoloTrace
/>
```

## Subpackages

Use individual pieces for more control:

```ts
import { autoMobileLayout, autoMobileConfig } from 'pltly/mobile'
import { themedLayout, DARK_THEME, fadeColor } from 'pltly/plotly'
import { useContainerWidth, useBreakpoints, useTheme } from 'pltly/react'
import { aggregate, rolling, generateStepWindows } from 'pltly/core'
```

### `pltly/mobile`

| Export | Description |
|--------|-------------|
| `mobileSafeLayout()` | `{ dragmode: false, xaxis: { fixedrange: true }, yaxis: { fixedrange: true } }` |
| `mobileSafeConfig()` | `{ scrollZoom: false, displayModeBar: false }` |
| `autoMobileLayout()` | Conditionally applies `mobileSafeLayout` on touch devices |
| `autoMobileConfig()` | Conditionally applies `mobileSafeConfig` on touch devices |
| `isTouchDevice()` | `true` when `(hover: hover)` media query doesn't match |

### `pltly/plotly`

| Export | Description |
|--------|-------------|
| `themedLayout(theme)` | Plotly layout props for a `PlotTheme` |
| `DARK_THEME` / `LIGHT_THEME` | Built-in theme presets |
| `fadeColor(hex)` | Desaturate a hex color for inactive traces (HSL: saturation → 30%, lightness → 50%) |
| `lerp(width, minW, maxW, minV, maxV)` | Clamped linear interpolation |
| `narrowYearTicks(years)` | Abbreviated year ticks for narrow screens (`2024` → `'24`) |
| `responsiveMargins(width, defaults, narrow?, threshold?)` | Width-adaptive margins |
| `buildTraces(options)` | Build scatter traces with stddev bands and smoothing |
| `createLayout(options)` | Layout with responsive ticks, theme, margins |

### `pltly/react`

| Export | Description |
|--------|-------------|
| `Plot` | Composed component (see [Quick Start]) |
| `useTheme()` | `{ isDark, theme }` — detects `data-theme` or `prefers-color-scheme` |
| `useContainerWidth()` | `{ ref, width }` — ResizeObserver-based |
| `useBreakpoints(width, config?)` | `{ narrow, wide }` — with hysteresis |
| `useLegendHover(plotRef, traceNames)` | `{ hoverTrace, handlers }` — DOM legend listeners |
| `useSoloTrace(traceNames, hoverTrace?)` | `{ soloTrace, activeTrace, onLegendClick, onLegendDoubleClick }` |
| `useAggregation(options)` | Auto window selection + aggregation + optional smoothing |
| `useMultiSeriesAggregation(options)` | Multi-series with shared window |
| `AggregationControl` | UI component for window/density/smoothing selection |

### `pltly/core`

Framework-agnostic aggregation algorithms:

| Export | Description |
|--------|-------------|
| `aggregate(data, options)` | Window aggregation with mean/stddev/min/max per metric |
| `rolling(data, options)` | O(n) centered rolling average (two-pointer) |
| `generateStepWindows(maxSteps)` | Generate 1-2-5 pattern window configs |
| `findOptimalWindow(windows, range, targetPoints)` | Log-space distance minimization |
| `detectGaps(data, getX, threshold)` | Find gap indices in sorted data |
| `splitAtGaps(data, gapIndices)` | Split array at gap positions |

## Bundle Size

`pltly` itself is small (the compiled JS is a few KB). The main cost is `plotly.js`:

| Bundle | Minified | Gzipped | Trace types |
|--------|----------|---------|-------------|
| `plotly.js` | ~3.5MB | ~1MB | All |
| [`plotly.js-basic-dist`] | ~1MB | ~300KB | scatter, bar, pie |
| [`plotly.js-dist-min`] | ~3.5MB | ~1MB | All (pre-minified) |

Since `pltly` uses `plotly.js` as a peer dependency, you choose which bundle to install. For most use cases (scatter/line charts), `plotly.js-basic-dist` is sufficient.

## License

MIT

[react-plotly.js]: https://github.com/plotly/react-plotly.js
[#2844]: https://github.com/plotly/plotly.js/issues/2844
[#3252]: https://github.com/plotly/plotly.js/issues/3252
[Quick Start]: #quick-start
[`plotly.js-basic-dist`]: https://www.npmjs.com/package/plotly.js-basic-dist
[`plotly.js-dist-min`]: https://www.npmjs.com/package/plotly.js-dist-min
