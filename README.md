# pltly

[![npm](https://img.shields.io/npm/v/pltly)][npm]

[Plotly.js][plotly] toolkit — mobile support, themes, legend interactions, label placement, aggregation.

## Features

- **Mobile-friendly**: touch scroll works naturally, with opt-in zoom/pan ([#2844], [#3252])
- **Responsive**: margins, ticks, and fonts adapt to container width
- **Themed**: auto-detects dark/light mode via `data-theme` or `prefers-color-scheme`
- **Interactive legends**: hover to highlight a trace, click to solo/unsolo
- **Label placement**: automatic repel solver for non-overlapping annotations
- **Aggregation**: window aggregation, rolling averages, and stddev bands for large timeseries

## Install

```bash
pnpm add pltly plotly.js-dist-min
```

Or use a smaller bundle like [`plotly.js-basic-dist`] (scatter/line/bar/pie only, ≈1MB vs ≈3.5MB minified). You can also pass a custom Plotly build via the `plotly` prop.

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

### Custom Plotly builds

Pass a pre-loaded Plotly instance or async loader to skip the default `import('plotly.js-dist-min')`:

```tsx
import Plotly from 'plotly.js/dist/plotly-basic.min.js'
<Plot data={data} layout={layout} plotly={Plotly} />

// Or as an async loader
<Plot data={data} layout={layout} plotly={() => import('plotly.js/dist/plotly-basic.min.js')} />
```

### Solo mode for stacked charts

For stacked bar charts, fading non-solo traces still takes up stack space. Use `soloMode="hide"` to fully remove them:

```tsx
<Plot data={stackedBars} layout={layout} soloMode="hide" />
```

### Event callbacks

```tsx
<Plot
  data={data}
  layout={layout}
  onRelayout={(e) => console.log('zoom/pan', e)}
  onDoubleClick={() => console.log('reset')}
  onAfterPlot={() => console.log('rendered')}
/>
```

### Brush selection

```tsx
<Plot
  data={data}
  layout={layout}
  brush
  onBrushChange={(sel) => console.log('selection', sel)}
/>
```

### Custom legends

Use `useTraceHighlight` for external legend UIs (disables the built-in legend interaction):

```tsx
const highlight = useTraceHighlight(traceNames)
<Plot data={data} layout={layout} highlight={highlight} />
// Wire highlight.setHoverTrace / highlight.toggleSolo to your custom legend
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
| `fadeColor(hex)` | Desaturate a hex color for inactive traces (HSL) |
| `lightenColor(hex, amount)` | Blend a hex color toward white |
| `lerp(width, minW, maxW, minV, maxV)` | Clamped linear interpolation |
| `narrowYearTicks(years)` | Abbreviated year ticks for narrow screens (`2024` → `'24`) |
| `responsiveMargins(width, defaults, narrow?, threshold?)` | Width-adaptive margins |
| `buildTraces(options)` | Build scatter traces with stddev bands, gap splitting, dual Y-axis |
| `createLayout(options)` | Layout with responsive ticks, theme, margins, dual Y-axis |
| `getSeriesLineProps(series, options)` | Per-series line styling (`hsl-nudge`, `dash`, `none` strategies) |
| `generateDateTicks(options)` | Two-line `"Hour\nM/D"` formatted date ticks |
| `repelLabels(points, options)` | Label placement solver (greedy candidates + force refinement) |
| `repelToAnnotations(points, layout, options)` | Convert a saved `RepelLayout` to Plotly annotations |
| `getColorAt(scale, t)` / `getColors(scale, n)` | Sample from built-in colorscales (inferno, viridis, plasma, etc.) |

### `pltly/react`

| Export | Description |
|--------|-------------|
| `Plot` | Composed component (see [Quick Start]) |
| `useTheme()` | `{ isDark, theme }` — detects `data-theme` or `prefers-color-scheme` |
| `useContainerWidth()` | `{ ref, width }` — ResizeObserver-based |
| `useBreakpoints(width, config?)` | `{ narrow, wide }` — with hysteresis |
| `useLegendHover(plotRef, traceNames)` | `{ hoverTrace, handlers }` — DOM legend listeners |
| `useSoloTrace(traceNames, hoverTrace?)` | `{ soloTrace, activeTrace, onLegendClick, onLegendDoubleClick }` |
| `useTraceHighlight(traceNames)` | Decoupled highlight/solo for custom legends (`setHoverTrace`, `toggleSolo`, `fadeTraces`) |
| `usePlotlyBrush(ref, opts?)` | Plotly selection brushing (`{ selection, clearSelection, setup }`) |
| `usePlotlyHoverDismiss(ref)` | Dismiss Plotly tooltips on outside click |
| `useRepelLabels(points, opts)` | Memoized React hook wrapping `repelLabels()` |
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

Since `pltly` uses `plotly.js` as a peer dependency, you choose which bundle to install. The default dynamic import loads `plotly.js-dist-min`; pass the `plotly` prop to use a different build. For most use cases (scatter/line charts), `plotly.js-basic-dist` is sufficient.

## License

MIT

[npm]: https://www.npmjs.com/package/pltly
[plotly]: https://plotly.com/javascript/
[#2844]: https://github.com/plotly/plotly.js/issues/2844
[#3252]: https://github.com/plotly/plotly.js/issues/3252
[Quick Start]: #quick-start
[`plotly.js-basic-dist`]: https://www.npmjs.com/package/plotly.js-basic-dist
[`plotly.js-dist-min`]: https://www.npmjs.com/package/plotly.js-dist-min
