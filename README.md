# pltly

[![npm](https://img.shields.io/npm/v/pltly)][npm]

[Plotly.js][plotly] toolkit — mobile support, themes, legend interactions, label placement, aggregation.

## Features

- **Mobile-friendly**: touch scroll works naturally, with opt-in zoom/pan ([#2844], [#3252])
- **Responsive**: margins, ticks, and fonts adapt to container width; year and date axes get as many tick labels as fit, unrotated, by default
- **Themed**: auto-detects dark/light mode via `data-theme` or `prefers-color-scheme`; a unified hover box takes the theme's background, not plotly's white
- **Interactive legends**: hover to highlight, click to solo/pin, drag to reorder
- **Custom hover**: touch-aware React tooltips replacing Plotly's native hover
- **Label placement**: automatic repel solver for non-overlapping annotations
- **Dual Y-axis alignment**: nice-number gridline alignment across two axes
- **Aggregation**: window aggregation, rolling averages, and stddev bands (linear and log scale)
- **Data tables**: any chart's numbers as a table under it, and a CSV download, with no per-chart code

## Install

```bash
pnpm add pltly plotly.js
```

Or use a smaller bundle like [`plotly.js-basic-dist`] (scatter/line/bar/pie only, ≈1MB vs ≈3.5MB minified). You can also pass a custom Plotly build via the `plotly` prop or `PlotlyProvider`.

`plotly.js` is an optional peer: apps that only draw with the [SVG backend](#pltlysvg) needn't install it, nor its types. Only `pltly/react` and `pltly`, which hold the plotly `<Plot>`, use plotly's types; such apps import from the other entries (`pltly/react/svg` has the hooks and components that work with either backend).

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

As in plotly, `layout.legend.itemclick: false` turns legend clicks off too (and `itemdoubleclick: false`, double-clicks), on either backend.

### Custom Plotly builds

Pass a pre-loaded Plotly instance or async loader to skip the default `import('plotly.js')`:

```tsx
import Plotly from 'plotly.js/dist/plotly-basic.min.js'
<Plot data={data} layout={layout} plotly={Plotly} />

// Or as an async loader
<Plot data={data} layout={layout} plotly={() => import('plotly.js/dist/plotly-basic.min.js')} />
```

Or use `PlotlyProvider` to set the bundle and config defaults for all `<Plot>` descendants:

```tsx
import { PlotlyProvider } from 'pltly/react'

<PlotlyProvider
  loader={() => import('plotly.js/dist/plotly-basic.min.js')}
  boldWeight={600}
  legendLetterSpacing="auto"
  deferAutoMargin  // fork-only; ignored by upstream plotly.js
>
  <App />
</PlotlyProvider>
```

Loader precedence: `plotly` prop > `PlotlyProvider` > `window.Plotly` > `import('plotly.js')`.
Per-plot props override provider defaults.

### Solo mode for stacked charts

For stacked bar charts, fading non-solo traces still takes up stack space. Use `soloMode="hide"` to fully remove them:

```tsx
<Plot data={stackedBars} layout={layout} soloMode="hide" />
```

A stack's legend and unified hover box list it top-first, as it's drawn, on both backends. plotly does that too, until a trace has a `legendgroup`: then `grouped+reversed` reverses within each group, not the groups' order, so a group per series (to fade or hide its parts together) lists the stack bottom-first. When no group has more than one legend item, `<Plot>` sets `legend.traceorder: 'reversed'` (`stackTraceorder`); a layout's own `traceorder` wins.

### What keeps a pin

A pinned legend item, heatmap cell, hover dock or pie wedge stays pinned through a click or tap on the chart's plot areas, legend, annotations and colorbars, and on any control on the page: a button, a link, a form field, or an ARIA widget (`role="tab"`, `"menuitem"`, `"switch"`, …). So changing an app's settings beside a chart keeps what it shows. A click anywhere else unpins, as does Escape.

- `data-pltly-unpin` on a control, or on a region of them, makes them unpin as the page around them does.
- `data-pltly-keep-pin` on a region keeps the pin through a click anywhere in it: a popover's root, say, so the tap on its backdrop that closes it doesn't unpin.
- Of the two, the nearer one counts.
- An app with a document click handler of its own ("unpin all", say) can skip the same targets with `keepsPin(target)` (`pltly/interaction`).

### Event callbacks

A chart reports each piece of its state a reader can change, in its own terms (not each gesture: a click, a tap, a scrub and the arrow keys all change the same pin), and the app can keep most of them itself: the chart shows what the app passes, and each change the reader makes asks for one, which the app may take, adjust or refuse.

| State | Callback | The app keeps it with |
|---|---|---|
| The legend's pinned trace; its hovered one; either | `onSoloTraceChange`; `onHoverTraceChange`; `onActiveTraceChange` | `soloTrace` |
| Traces toggled off | `onHiddenTracesChange` | `hiddenTraces` |
| A legend item's parts (swatch, label): hover, click | `onLegendItem` (`false` refuses a click) | |
| The legend's order (a drag) | `onTraceReorder` | `data`'s order |
| The x range; other view changes | `onXRangeChange`; `onRelayout` | `xRange`; `layout` |
| The hovered point; a click on one | `onHover` / `onUnhover`; `onClick` | |
| An annotation: hover, click | `onHoverAnnotation` / `onUnhoverAnnotation`; `onClickAnnotation` | |
| The hover dock's pinned x | `onPinnedXChange` | `pinnedX` |
| The data table, shown or not | `datatable.onOpenChange` | `datatable.open` |
| A failure to draw | `onError` | |
| SVG: a heatmap's pinned cell; the cells shown (hovered, pinned) | `onPinnedCellChange`; `onCellsChange` | `pinnedCell` |
| SVG: the points the dock pins in a figure with a heatmap | `onPinnedPointsChange` | `pinnedPoints` |
| SVG: a heatmap's picked rows and columns; a band hovered | `onPicksChange`; `onBandHover` | `picks` |
| SVG: the colorbar's highlighted value | `onColorbarHover` | |
| plotly: renders; double-clicks; a brush | `onInitialized`, `onUpdate`, `onAfterPlot`; `onDoubleClick`; `onBrushChange` | |

`<PieChart>` (`pltly/pie`) reports its active wedge (`onActiveChange`) and pinned one (`onPinnedChange`; `pinned` keeps it).

```tsx
const [year, setYear] = useState<TableCell>(null)

<Plot
  data={data}
  layout={layout}
  hover="dock"
  pinnedX={year}                                       // e.g. from the URL
  onPinnedXChange={setYear}                            // a click, a tap, a scrub, ×, Escape
  onXRangeChange={r => setRange(r)}
  onActiveTraceChange={(name) => console.log('active', name)}
  fadeOpacity={0.4}  // configurable fade level (default: auto)
/>
```

### A controlled x range

`xRange` makes the x axis a controlled component, on both backends. The axis shows `xRange` (`null`: autorange), over `layout.xaxis.range`. A pan or box zoom previews the move; when the drag ends, `onXRangeChange` gets the range it asks for (`Date`s on a date axis, numbers on others), and the axis shows whatever `xRange` the app passes back: that range, one it snapped or clamped, or the one it had. So putting a range back needs no `uirevision` bumps. A double-click asks for `null`. On a date axis, `xRange` also takes plotly's date strings or epoch ms, read as local time (as plotly reads them). On a log axis (plotly backend), both props use log10 of the ends, as plotly's `range` does. `onRelayout` still gets plotly's update.

```tsx
const [range, setRange] = useState<XRange | null>([new Date(2024, 0, 1), new Date(2024, 6, 1)])

<Plot
  data={data}
  layout={{ dragmode: 'pan', yaxis: { fixedrange: true } }}
  xRange={range}
  onXRangeChange={r => setRange(r && clampToData(r))}  // the app's own rule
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

### Keep the unified hover box in place

With `hovermode: 'x unified'`, plotly moves the box up and down with the hovered points. `unifiedHoverY` keeps its top at a fixed distance (px) from the figure's top:

```tsx
<Plot data={data} layout={{ hovermode: 'x unified' }} unifiedHoverY={24} />
```

### The numbers plotted, as a table and a CSV

`datatable` puts a "Table" toggle and a "CSV" download under the chart, on both backends:

```tsx
<Plot data={data} layout={layout} datatable={{ name: 'Car crash deaths, by year' }} />
```

The table has a row per x value (a horizontal bar's y) and a column per legend item, with no per-chart code (`figureTable(data, layout)`, `pltly/core/table`):

- **Series:** bar and scatter traces with a `name`, drawn (`'legendonly'` ones with `legendonly: true`). Left out: `showlegend: false` helpers (12-month averages, σ bands), `fill: 'toself'` shapes, and traces with `meta: { table: false }`.
- **Parts:** a `showlegend: false` trace with a shown one's name (and `legendgroup`) is part of it: a stack's parts sum, and a line's parts give its value where they meet.
- **Total:** a "Total" column sums the bars under `barmode: 'stack'` or `'relative'` (`total` forces it on or off).
- **Headers:** the first column takes the category axis' title; failing that, the values name it (Year, Month, Date). A value axis' `tickprefix` / `ticksuffix` labels its columns, e.g. "Ratio (×)".
- **Numbers:** the table shows each column as its hover does (`yhoverformat`, a `%{y:…}` in `hovertemplate`, or the axis' `hoverformat`), else with thousands separators. The CSV keeps raw values; with `csv: 'rounded'`, it has the numbers as the table shows them, without thousands separators, a currency symbol or an SI prefix (`toCsv(table, { rounded: true })`).

`name` names the file (`car-crash-deaths-by-year.csv`), `formatX` shows each x (e.g. a date as "Dec 28"), and `table` takes a table of the app's own. `defaultOpen` shows the table at first; `open` keeps whether it shows the app's (in the URL, say), the toggle asking `onOpenChange`. `<PlotDataTable data={…} layout={…} />` renders it apart from a plot, and `useDataTable` gives its buttons and table apart, for a row the page already has (both from `pltly/react/datatable`).

A chart loads the table's code (`pltly/core/table`, `pltly/react/datatable`) with `import()` when it first shows one, as it does a hover dock's readout (`hover: 'dock'`), so apps that use neither leave them out of their first load. Those entries are where to import them from: an app that imports one statically bundles it up front. Its parts carry classes (`.pltly-datatable`, `-toggle`, `-csv`, `-scroll`), and custom properties theme them (`--pltly-datatable-border`, `-head-bg`, `-stripe`, `-max-height`). Its buttons, like any control on the page, leave a pinned trace pinned.

### Ticks that fit

On a year axis (integer x values in 1800–2200) or a date axis spanning two months or more, `<Plot>` labels as many ticks as fit the plot area, unrotated, on both backends: every year ('14 '15 …), every 2nd, 5th, 10th …, or on dates every 1, 2, 3 or 6 months (Jan '24 Apr Jul …) before years. They re-fit when the plot resizes, and after a zoom or pan; zoomed in to under two months, a date axis gets plotly's own ticks (by day or week), the zoom and the hover format kept. It applies to x axes whose `tickvals`, `tickmode`, `dtick` and `nticks` the app hasn't set; `<Plot fitTicks={false}>` turns it off.

Hover labels keep the full value (2014, Feb 2024), in every hover mode: each tick sits a hair (`TICK_NUDGE`, 1/5000 of the range) after the value it labels, past where plotly would label a hovered value with the tick's text. On date axes it sets a `hoverformat` as coarse as the data (`%Y`, `%b %Y`, `%b %-d, %Y`), unless the app set one. A `tickangle` the app set stays.

Zooming re-fits through `xaxis.uirevision` (set to the data's extent, unless the layout sets a `uirevision`), so plotly keeps the zoomed range when the new ticks redraw it. `fittedXTicks(data, xaxis, width)` (`pltly/plotly`) is the same choice as a function. `demo/fit-ticks.html` shows it on both backends.

### Stacked, grouped or lines, with labels that fit

`seriesTraces` draws the same series as stacked bars, grouped bars or lines, showing counts or percentages, with optional value labels. `legendBelow` puts the legend a fixed distance under the axis, with a bottom margin that holds it. Both size themselves to the plot area's width, from `usePlotAreaWidth`, as do `yearTicks` / `hourTicks` (as many tick labels as fit, unrotated) where `<Plot>`'s own [fitted ticks][ticks-that-fit] don't apply, e.g. hours:

```tsx
const ref = useRef<HTMLDivElement>(null)
const plotWidth = usePlotAreaWidth(ref)
const plotHeight = 300

const { traces, barmode, yaxis, uniformtext, annotations } = seriesTraces(years, series, {
  mode: 'stack',   // 'stack' | 'group' | 'lines'
  value: 'pct',    // 'n' | 'pct'
  labels: 'in',    // 'in' | 'out' | 'off'
  plotWidth, plotHeight,
})
const { legend, marginB } = legendBelow({ names: series.map(s => s.name), plotWidth, plotHeight })
const layout = {
  barmode, yaxis, annotations, legend,
  ...uniformtext && { uniformtext },
  margin: { t: 10, r: 10, l: 50, b: marginB },
}

<div ref={ref}>
  <Plot data={traces} layout={layout} style={{ height: 10 + plotHeight + marginB }} />
</div>
```

Labels get the most readable fit their bars allow. Inside a bar: across it, else turned 90°. Above bars: across, else turned, else only on the bars where a label clears the other bars and labels, tallest first. When none of the labels you ask for fit, you get the plot's next option that does: `seriesTraces` also returns the `labels` it drew, and `labelOptions` for a label toggle: all three modes, each the plot can't draw saying why (`'lines'`, `'total'` when every stack is 100%, `'narrow'` when its bars are too narrow). Disable those buttons, with a tooltip saying why, rather than dropping them, so the toggle row keeps its width as the plot's mode or value changes.

For controls, `pltly/core` has the options each plot mode offers (`resolveMode`, `labelModes`, `labelOptions`, `resolveLabels`) and one-letter URL codecs for them (`modeParam`, `valueParam`, `labelParam`, `legendModeParam`, which fit [use-prms]'s `Param`); `SeriesIcon` and `LabelIcon` are icons for their buttons. `demo/plot-kit.html` puts it all together, on both backends.

### Each month's mean: over all years, a trailing window, or none

A plot with a trace per year and the months on x can show each month's mean over the years shown (`'all'`), each year's mean with the years before it (`'5'`), or none (`'off'`). `withMeans` (`pltly/plotly`) builds the figure for a mode:

```tsx
import { MEAN_MODES, meanParam, resolveMeanMode } from 'pltly/core'
import { withMeans } from 'pltly/plotly'
import { meanToggleOptions, useTheme } from 'pltly/react/svg'

const mode = resolveMeanMode(requested, MEAN_MODES)  // `requested` from `meanParam`: `?ma=5`
const { theme } = useTheme()
const { data, layout } = withMeans(yearTraces, {
  mode,
  plot: 'group',                 // or 'lines'
  prior: valuesOfEarlierYears,   // counted in the windows, so a later first year doesn't shorten them
  format: ',.0f',
  theme,
})
// <Toggle options={meanToggleOptions(MEAN_MODES)} value={mode} onChange={…} />: "All yrs", "10 yr", "5 yr", "3 yr", "Off"
<Plot backend={SvgBackend} data={data} layout={{ ...myLayout, barmode: 'group', ...layout }} />
```

As grouped bars, the SVG backend draws the means (`layout.groupmeans`): a line across each month's bars, with the mean on the hover box's title, or each year's trailing mean over its bar, joined across the years. As lines, a dotted line goes through each month's mean, or the latest 5 years' there. With a window, each year's hover row gets its mean (`2024 : 55 (5-yr avg 50.6)`), on either backend. The math is in `pltly/core` too (`seriesMeans`, `meanLine`), so a Worker's card can draw the same numbers. `demo/means.html` has the picker on both backends.

### Custom hover tooltips

Replace Plotly's native tooltips with a React component:

```tsx
const hover = useCustomHover({ traceNames })

<Plot data={data} layout={layout} customHover={hover} />
{hover.state && <HoverBox state={hover.state} />}
```

Touch-aware: on touch devices, tapping toggles the tooltip instead of hover.

### Custom legends

Use `useTraceHighlight` for external legend UIs (disables the built-in legend interaction):

```tsx
const highlight = useTraceHighlight(traceNames, { debounceMs: 50 })
<Plot data={data} layout={layout} highlight={highlight} />

// Touch-aware handlers for each legend item (pointer events):
{traceNames.map(name => (
  <div key={name} {...highlight.handlers(name)}>{name}</div>
))}
```

For Plotly's built-in legend with pin-to-select behavior:

```tsx
const legend = usePinnedLegend({
  allItems: itemKeys,
  selectedItems,
  setSelectedItems,
  nameMap: { stationA: 'Station A', stationB: 'Station B' },
})

<div ref={legend.containerRef} onClick={legend.onContainerClick}>
  <Plot
    data={data}
    onLegendClick={legend.onLegendClick}
    onLegendDoubleClick={legend.onLegendDoubleClick}
    onAfterPlot={legend.onAfterPlot}
  />
</div>
```

### Dual Y-axis alignment

Align gridlines across two Y-axes with nice-number tick intervals:

```tsx
const alignment = useAlignedDualAxes({
  values1: leftValues,
  values2: rightValues,
  density: { pxPerTick: { min: 50, max: 100 } },
  height: plotHeight,
})
// Spread alignment.yaxis / alignment.yaxis2 into layout
```

### Drag-to-reorder legend items

```tsx
<Plot data={data} layout={layout} onTraceReorder={(newOrder) => setOrder(newOrder)} />
```

### Legend highlight styling

The active (hovered/pinned) legend item is bolded and its line is widened for emphasis. Two props tune the bolding to avoid layout shift:

```tsx
<Plot
  data={data}
  layout={layout}
  boldWeight={600}             // font-weight for active item (default: 600)
  legendLetterSpacing="auto"   // pre-reserve width on inactive items (default: 'auto')
/>
```

`'auto'` derives letter-spacing from `boldWeight`: heavier weights get more spacing (0.8px for 700+, 0.6px for 600+, 0.3px lighter). Set a number to override, or `0` to disable. Both props are also accepted by `PlotlyProvider` as app-wide defaults.

### Dual-axis fade on highlight

On dual-axis plots, fade the axis not associated with the highlighted trace (tick labels, gridlines, and axis title drop to 0.2 opacity):

```tsx
<Plot data={data} layout={layout} fadeInactiveAxis />
```

The axis is derived from each trace's `yaxis` field (`'y'` vs `'y2'`).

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
| `themedHoverLabel(layout, theme)` | A unified hover box on the theme's background where it would be white (plotly's, over `themedLayout`'s transparent paper); `<Plot>` applies it on both backends |
| `stackTraceorder(data, layout)` / `withStackTraceorder(layout, order)` | `'reversed'` for a stack whose legendgroups have one legend item each (top-first, where plotly's `grouped+reversed` would list it bottom-first); `<Plot>` applies it on both backends |
| `DARK_THEME` / `LIGHT_THEME` | Built-in theme presets |
| `fadeColor(hex)` | Desaturate a hex color for inactive traces (HSL) |
| `lightenColor(hex, amount)` | Blend a hex color toward white |
| `lerp(width, minW, maxW, minV, maxV)` | Clamped linear interpolation |
| `fittedXTicks(data, xaxis, width)` | `<Plot>`'s default x ticks on year and date axes ([above][ticks-that-fit]), or null where it leaves them to plotly |
| `xAxisFit(data, xaxis)` / `fitXTicks(fit, width, range?)` | The same in two steps: whether and what to fit, then the ticks across a width (and zoomed range) |
| `yearTicks(first, last, width)` / `monthTicks(lo, hi, width)` / `hourTicks(width)` | Year / month / hour-of-day tick labels, as many as fit unrotated |
| `fitTicks(n, width, options)` | The first of several ways to label evenly spaced ticks that fits |
| `seriesTraces(x, series, options)` | Stacked bars, grouped bars or lines; counts or %; value labels (see [above][series-traces]) |
| `withMeans(traces, options)` | A by-month plot's means for a `MeanMode`: `groupmeans` and the years before (grouped bars), or a dotted mean line (lines); each row's trailing mean (see [above][means]) |
| `legendBelow(options)` | A legend a fixed distance below the axis, and the margin that holds it |
| `narrowYearTicks(years)` | Abbreviated year ticks, rotated (deprecated: use `yearTicks`) |
| `responsiveMargins(width, defaults, narrow?, threshold?)` | Width-adaptive margins |
| `buildTraces(options)` | Build scatter traces with stddev bands, gap splitting, dual Y-axis |
| `createLayout(options)` | Layout with responsive ticks, theme, margins, dual Y-axis |
| `getSeriesLineProps(series, options)` | Per-series line styling (`hsl-nudge`, `dash`, `none` strategies) |
| `generateDateTicks(options)` | Two-line `"Hour\nM/D"` formatted date ticks |
| `repelLabels(points, options)` | Label placement solver (greedy candidates + force refinement) |
| `repelToAnnotations(points, layout, options)` | Convert a saved `RepelLayout` to Plotly annotations |
| `getColorAt(scale, t)` / `getColors(scale, n)` | Sample from built-in colorscales (inferno, viridis, plasma, etc.) |
| `alignDualAxes(options)` | Compute aligned `dtick` + `range` for two Y-axes (nice-number 1-2-2.5-5 family) |

### `pltly/react`

| Export | Description |
|--------|-------------|
| `Plot` | Composed component (see [Quick Start]) |
| `useTheme()` | `{ isDark, theme }` — detects `data-theme` or `prefers-color-scheme` |
| `useContainerWidth()` | `{ ref, width }` — ResizeObserver-based |
| `usePlotAreaWidth(ref)` | Width of the plot area (between the axes), on either backend |
| `SeriesIcon` / `LabelIcon` | Icons for plot modes, legend click modes and value labels |
| `useBreakpoints(width, config?)` | `{ narrow, wide }` — with hysteresis |
| `useLegendHover(plotRef, traceNames)` | `{ hoverTrace, handlers }` — DOM legend listeners |
| `useSoloTrace(traceNames, hoverTrace?)` | `{ soloTrace, activeTrace, onLegendClick, onLegendDoubleClick }` |
| `useTraceHighlight(names, opts?)` | Decoupled highlight/pin/solo for custom legends (`handlers(label)` for pointer events, `fadeTraces`, opt-in `debounceMs`) |
| `useTraceLegend(items, selected, set, nameMap?)` | Selection-based legend interaction with nameMap, fading, DOM styling |
| `usePinnedLegend(opts)` | High-level hover-to-highlight + click-to-pin for Plotly's built-in legend |
| `useCustomHover(opts)` | Custom React hover tooltips (touch-aware, date-axis-aware positioning) |
| `HoverBox` | Positioned hover container with viewport-aware flipping |
| `useAlignedDualAxes(opts)` | Aligned dual Y-axis tick/range computation |
| `useLegendDragReorder(ref, names, onReorder)` | Drag-to-reorder legend items via pointer events |
| `usePlotlyBrush(ref, opts?)` | Plotly selection brushing (`{ selection, clearSelection, setup }`) |
| `usePlotlyHoverDismiss(ref)` | Dismiss Plotly tooltips on outside click |
| `useRepelLabels(points, opts)` | Memoized React hook wrapping `repelLabels()` |
| `PlotlyProvider` | Context provider for Plotly bundle + config defaults (`boldWeight`, `legendLetterSpacing`, `deferAutoMargin`) |
| `legendContainerStyle` / `legendItemStyle` | Flush hover target styles for custom legend containers (no dead zones) |
| `useAggregation(options)` | Auto window selection + aggregation + optional smoothing |
| `useMultiSeriesAggregation(options)` | Multi-series with shared window |
| `AggregationControl` | UI component for window/density/smoothing selection |

### `pltly/svg`

The SVG backend (experimental) draws bar and line charts from the same `data` and `layout`, without plotly. Move a chart onto it by passing it to `<Plot>`, or render it directly where nothing needs plotly:

```tsx
import { Plot } from 'pltly/react'
import { SvgBackend, useTheme } from 'pltly/react/svg'
import type { Layout, Trace } from 'pltly/svg'

<Plot backend={SvgBackend} data={data} layout={layout} />
<SvgBackend data={data} layout={layout} />  // without `<Plot>`'s plotly path
```

`pltly/react` doesn't import it, so apps that only use plotly don't bundle it. Nothing outside `pltly/react` and `pltly`, code or types, imports plotly.js, so an app that renders `<SvgBackend>` directly needn't install it. `pltly/react/svg` also exports `pltly/react`'s hooks and components that work with either backend (`useCustomHover`, `useTraceHighlight`, `usePlotAreaWidth`, `LegendRow`, `SeriesIcon`, …), and `pltly/plotly`'s helpers (`seriesTraces`, `repelLabels`, `legendBelow`, `themedLayout`, …) return types both backends' props take. `<SvgBackend>`'s props are `<Plot>`'s, typed by `pltly/svg`'s `Trace` and `Layout` (what the SVG backend draws) instead of plotly's, and without the plotly-only ones (`brush`, `highlight`, …). Through `<Plot backend={SvgBackend}>` it gets `<Plot>`'s plotly-typed props and checks them as it renders. `SvgPlot` (from `pltly/svg`) is the renderer underneath, without `<Plot>`'s theme and mobile layers.

To drop plotly.js from an app: render `<SvgBackend>` itself, typed with `pltly/svg`'s `Trace` / `Layout`; import from `pltly/core`, `pltly/plotly`, `pltly/react/svg` and `pltly/svg` (not `pltly` or `pltly/react`, whose types import plotly's); then remove `PlotlyProvider`, plotly.js and `@types/plotly.js`. After bumping pltly, restart a running Vite dev server with `--force`: it keeps the old version's `exports`, so a newer entry (e.g. `pltly/react/svg`) doesn't resolve until then.

The SVG backend also draws charts where there's no browser, e.g. a link preview in a Worker:

```ts
import { fontMeasureText, layoutScene } from 'pltly/svg'
import { sceneToSvg } from 'pltly/svg/static'  // needs `react-dom`

const measureText = fontMeasureText([
  { family: 'Inter', weight: 400, data: regularTtf },  // ArrayBuffer | Uint8Array, TTF or OTF
  { family: 'Inter', weight: 600, data: semiboldTtf },
])
const scene = layoutScene(data, { ...layout, font: { family: 'Inter' } }, {
  width: 800, height: 420, measureText,
  themeColors: { paper: '#111', plot: '#111', text: '#ddd', grid: '#333' },  // where the layout sets none; `{}` for plotly's
})
const svg = sceneToSvg(scene)  // for a file, or a rasterizer like resvg with the same fonts
```

On touch screens, a swipe over an SVG plot scrolls the page, and a tap shows the hover there. `config.touch` opts into gestures (plotly's touch drags pan or zoom wherever `dragmode` allows):

- `'drag'`: one finger pans or zooms, per `dragmode`, as the mouse does (`touchDrag: true` is the same).
- `'scrub'`: one finger dragged sideways moves the hover (`onHover`; it stays when the finger lifts), and a vertical swipe still scrolls the page (`scrub: 'any'`: one finger moves the hover whichever way it goes, and the page scrolls from outside the plot areas); two fingers pan and pinch x; a double tap is a double-click.
- `'pan'`: one finger dragged sideways pans x, and a vertical swipe scrolls the page; two fingers zoom x about where they began, without panning; a tap shows the hover (or pins a heatmap cell); a long press (350ms), then a drag, moves the hover in any direction, which stays when the finger lifts; a double tap is a double-click.

With either, `<Plot>`'s mobile layout (which turns dragging off on touch devices) steps aside. `config.scrollZoom: true` zooms with the wheel, as plotly's.

`config.loupe` shows what's under a long press's finger (350ms), magnified, in a circle above it, with a heatmap's hovered cell outlined (its cells as they are, without the `hovercross`), until it lifts: with `'pan'`, the press that scrubs; with `'scrub'`, a finger held still before it scrubs (one that moves first scrubs without it). `true` is 96px across at 2.5×; `{ size, zoom }` sets them, and `zoom: { x, y }` magnifies each axis its own, for cells thin across and tall (a year of days on a phone: `{ x: 8, y: 1.5 }`), lines and dots stretching with them.

An axis's `minallowed` / `maxallowed` (plotly's) bound what it shows. On the SVG backend every gesture stays within them as it moves: a pan stops at an edge, a zoom out (wheel or pinch) stops at the bounds, and a pinch at an edge zooms about the edge. plotly's pans narrow past a bound, then snap back. A controlled x (`xRange`) gets the bounded range, so the app needs no clamp of its own.

In a browser, `figureOf` and `toImage` export a plot as shown, as `Plotly.toImage(gd, …)` does for plotly:

```ts
import { figureOf } from 'pltly/svg'

const figure = figureOf(containerEl)  // what the plot in (or around) it last drew, and its CSS theme colors
const { toImage } = await import('pltly/svg/static')  // keeps `react-dom/server` out of the main bundle
const png = await toImage({ ...figure, layout: { ...figure.layout, title: { text: 'Rides' } } }, { width: 1200, height: 630, scale: 2 })
```

### `pltly/core`

Framework-agnostic: aggregation algorithms, and the options and formatting behind plot controls. No DOM or plotly, so a Worker can import it.

| Export | Description |
|--------|-------------|
| `aggregate(data, options)` | Window aggregation with mean/stddev/min/max per metric (`xScale: 'log'` for geometric windows) |
| `rolling(data, options)` | O(n) centered rolling average (two-pointer, log-scale aware) |
| `generateStepWindows(maxSteps)` | Generate 1-2-5 pattern window configs |
| `generateLogWindows({ max, min? })` | Generate log-space window configs (geometric boundaries) |
| `findOptimalWindow(windows, range, targetPoints)` | Log-space distance minimization |
| `detectGaps(data, getX, threshold)` | Find gap indices in sorted data |
| `splitAtGaps(data, gapIndices)` | Split array at gap positions |
| `modeParam` / `valueParam` / `labelParam` / `legendModeParam` | URL codecs for plot modes, counts / %, value labels, and legend clicks |
| `resolveMode(requested, allowed)` / `labelModes(mode, value)` / `resolveLabels(requested, allowed)` | What a plot offers, and its default |
| `labelOptions(mode, value, pctOf, unfit)` | A label toggle's buttons: all three, each the plot can't draw saying why |
| `fmtNum(n)` / `fmtPct(f)` | Short labels: `17k`, `1.5M`; `40%`, `4.5%` |
| `iconSvg(iconShapes(mode, show), color)` | `SeriesIcon` as markup, for pages without React |
| `MEAN_MODES` / `meanParam` / `resolveMeanMode(requested, allowed)` / `meanLabel(mode)` | A mean picker's modes (all years, a 10- / 5- / 3-year window, off), its URL codec, its default, and its name (`'5-yr avg'`) |
| `seriesMeans(values, mode, prior)` / `meanLine(values, mode, prior)` | Each series' means by point, as `groupmeans` draws them, and the lines mode's mean line, from values (a Worker's card) |
| `figureTable(data, layout, opts)` / `toCsv(table, { rounded })` / `csvFileName(name)` | A chart's plotted numbers as a table (a row per x value, a column per legend item, a Total over stacked bars), as CSV, and a file name for it (`datatable`). From `pltly/core/table`, its own entry (charts load it when they show a table) |
| `xRangeOf(update)` / `withXRange(layout, range)` | The x range a `plotly_relayout` update asks for (`Date`s on a date axis, `null` to autorange), and a layout showing one: what `xRange` / `onXRangeChange` use |

## Bundle Size

`pltly` itself is small (the compiled JS is a few KB). The main cost is `plotly.js`:

| Bundle | Minified | Gzipped | Trace types |
|--------|----------|---------|-------------|
| `plotly.js` | ~3.5MB | ~1MB | All (default) |
| [`plotly.js-basic-dist`] | ~1MB | ~300KB | scatter, bar, pie |

Since `pltly` uses `plotly.js` as an optional peer dependency, you choose which bundle to install, or none, if every chart is on the SVG backend. The default dynamic import loads `plotly.js`; pass the `plotly` prop or `PlotlyProvider` to use a different build. For most use cases (scatter/line charts), `plotly.js-basic-dist` is sufficient.

## License

MIT

[npm]: https://www.npmjs.com/package/pltly
[plotly]: https://plotly.com/javascript/
[#2844]: https://github.com/plotly/plotly.js/issues/2844
[#3252]: https://github.com/plotly/plotly.js/issues/3252
[Quick Start]: #quick-start
[series-traces]: #stacked-grouped-or-lines-with-labels-that-fit
[means]: #each-months-mean-over-all-years-a-trailing-window-or-none
[ticks-that-fit]: #ticks-that-fit
[use-prms]: https://github.com/runsascoded/use-prms
[`plotly.js-basic-dist`]: https://www.npmjs.com/package/plotly.js-basic-dist
