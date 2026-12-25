# Plotly feature-usage inventory across all consumers

*(2026-08-15 audit, run from the watchy session that seeded [svg-backend.md](./svg-backend.md). Method: per-chart read of the three heaviest consumers + a `package.json` sweep of `~/c` for every other plotly/pltly user.)*

## Consumers

### pltly consumers (GitLab tarball or workspace pin)

| Project | Plotly source | Notes |
|---|---|---|
| `~/c/hccs/path/www` | fork `runsascoded/plotly.js#cf90c76`, `plotly.js/basic` entry | deep-dive below |
| `~/c/hccs/ctbk/www` | fork `#1aa3c51`, `plotly.js/basic` | deep-dive below; **3 charts already migrated to uPlot** |
| `~/c/hccs/crashes/www` | fork `#cf90c76`, `lib/index-basic.js` | deep-dive below |
| `~/c/oa/tomat/site` | fork `#3b2b2021`, custom `index-basic` + `heatmap` register (`src/App.tsx:24-33`) | heaviest consumer after the three: ~12 charts, `scattergl`, `heatmap`, log axes, `xaxis2`/`yaxis2` subplot-ish layouts, `onRelayout`→URL sync (`viz/JointHistPlot.tsx:54,107`), `usePinnedLegend`/`useTraceHighlight` |
| `~/c/awair/www` | fork `#cf90c76e` via `plotly.js/factory` `createPlotly()` (`main.tsx:18`) | one ~1130-line chart: `dragmode:'pan'` + `onRelayout` (+ echo-guard `useLatestMode.ts:12`), `yaxis2` + second native legend, `hovermode:'x unified'` w/ synthetic header traces, custom React legend w/ per-trace opacity |
| `~/c/hccs/hbt/www` | fork `#4b74cad1`, `lib/index-basic.js` + local `plotly-basic.d.ts` shim | stacked/grouped bars + scatter; `repelLabels` annotations; **no zoom/pan**; native + `LogoLegend` custom legends; memoization workarounds for `Plotly.react` hover feedback (`UnifiedChart.tsx:235,306`) |
| `~/c/hccs/household-vehicles/www` | fork `#4b74cad1`, `lib/index-basic.js` | one chart: bars, `barmode` group/stack toggle, native legend, no zoom |
| `~/c/jc-taxes/www` | stock `plotly.js-basic-dist-min@^3.7` (only stock-dist consumer) | 3 small charts: stacked bar + scatter, `yaxis2`, text-mode label trace, no zoom |
| `~/c/apvd` (+ `~/c/rac/apvd/server`, `pltly: workspace:*`) | stock `plotly.js@^2.35` via `react-plotly.js` `lazy()` | pltly used as **data layer only** (`useLinearAggregation`, `buildTraces`, `AggregationControl`); log x + `yaxis2` log, `dragmode:'pan'`, `shapes` |

### Raw plotly (no pltly)

| Project | Notes |
|---|---|
| `~/c/380nwk/budget/www` | `react-plotly.js` + full `plotly.js-dist-min` (no code-splitting); bars (`relative`/`group`/`stack`), scatter, **the fleet's only `pie`**; `dragmode:'zoom'` + `onRelayout` (`MonthlyPnLChart.tsx:385,435`); annotation sets |
| `~/c/ire/www` | `react-plotly.js` `dynamic()`; renders **arbitrary notebook-emitted figures** — no fixed feature set; sizing/modebar workarounds. Not migratable to a fixed-scope renderer; keep on plotly backend |
| `~/c/oa/automation` | Vue/Slidev, imperative `Plotly.newPlot` + `plotly_click`/`plotly_legendclick`; bars + annotations. **Out of scope for a React backend** |
| `~/c/js/next-plotly` | `@rdub/next-plotly` — pltly's predecessor; no remaining consumers found. Candidate for archival |

Abandoned/stale: `~/c/sql.js-httpvfs` has `@types/react-plotly.js` as its only reference (zero imports).

Python plotly users (separate universe, listed for completeness): jc-taxes, ire, 380nwk (budget + mortgage-calculator), disk-tree, utz, oa/marin-gcs-usage, oa/marin, trackio, kaleido.

### Fork-pin fragmentation

Three different commits of `runsascoded/plotly.js` are live: `#4b74cad1` (hbt, household-vehicles), `#cf90c76` (path, crashes, awair), `#3b2b2021` (tomat) — plus custom entry points (`factory`/`createPlotly`, hand-registered `heatmap`). The local forks carry named bug repros: `~/c/plotly.js/examples/{react-stale-redraw,bar-stale-fill}`, `~/c/react-plotly.js/zorder-pan-bug-test/` — i.e. the patches are workarounds for plotly's React-diffing model, and disappear by construction in a React-native renderer.

## Per-chart deep dive: path / ctbk / crashes

All three: pltly `<Plot>` (never `react-plotly.js`), dynamic-import behind `PlotlyProvider`, plotly-**basic** bundle, `displayModeBar: false` everywhere, `scrollZoom: false` everywhere.

### path (`~/c/hccs/path/www/src`)

Shared `plot-utils.tsx` wrapper: `hovermode:'x unified'`, both axes `fixedrange` by default, responsive margins via `matchMedia`, legend flips horizontal-below on narrow, `soloMode` auto-`'hide'` for stacked bars (`:133-134`).

- **RidesPlot** (1315 lines; densest chart in the fleet): `bar` `barmode:'relative'` + per-station lines + `showlegend:false` average overlay; date `dtick` `'M3'|'M6'|'M12'` by range/viewport, `tickformat "%b '%y"`, `tickangle:-45`, `rangemode:'tozero'`, `.0%` ticks; `shapes` paper-ref hline at 100%-of-2019 (`:554-559`); **`repelLabels`** endpoint annotations with line/rect obstacles + connectors (`:433-499`); `visible:'legendonly'` for non-selected (legend stays a discovery surface); `soloTrace`/`externalActiveTrace` cross-plot linking. No zoom.
- **MonthlyPlots**: grouped bars, one trace per year from `INFERNO`/`getColorAt`; array ticks; `activeStyle` restyle `{width:.25, zorder:100, text, textposition:'outside'}` (`:28-37`).
- **HourlyPlot**: bars, runtime `'stack'`↔`'group'`; 24 array ticks; outside `texttemplate '%{y:.2s}'`; `fadeOpacity:.15`.
- **BridgeTunnel**: stacked bars + `.0%` lines + `hoverinfo:'skip'` reference line; fixed y-range; **`linkedTraces`** derived-average trace (`:668-690`); `activeStyle`/`inactiveStyle`.
- **EntriesVsExitsBars**: the one path dual-axis chart — `barmode:'overlay'` mirrored ±bars + `yaxis2` (`overlaying:'y', side:'right'`, `'+.0%'`, own range); symmetric custom ticks, zeroline, `customdata` hovertemplate.
- **Airports**: stacked bars on a true `xaxis.type:'date'`; `%{fullData.name}` hovertemplate.
- **StationsMap/BTFlowMap**: *not plotly* — Leaflet + hand-rolled SVG pie wedges (`StationsMap.tsx:1037-1051`), geo-sankey. Precedent: bespoke SVG glyphs already outperformed plotly here.

### ctbk (`~/c/hccs/ctbk/www/src`)

Already runs **two renderers**: 3 charts on uPlot (`StationRidesChart`, `StationAvailabilityChart`, `OverviewAvailabilityChart`) with `src/uplot/useDragPan.ts` explicitly reimplementing "Plotly's `onRelayout`-after-drag behavior" (`:5`) and an app-rendered click/dblclick-solo legend (`StationAvailabilityChart.tsx:240-312`).

- **YmrgtbChart** (flagship): stacked bars, `bargap:0`, **bar `width` in data units (ms)**, hairline `marker.line` separators; rolling-avg lines as **outline pairs** (width-7 backing + width-4 color, shadow `hoverinfo:'skip'`); `legendrank` throughout; **`dragmode:'pan'` with `yaxis.fixedrange:true`** (x-only pan); **`uirevision` at layout *and* per-axis** (`ymrgtb-layout.ts:73,109`) so filter changes recompute y-autorange without nuking legend state; **`onRelayout` → app date-range state** with clamping, month snapping, and a `snapCounter`→`uiRevision` bump to force plotly back (`pages/Home.tsx:196-235`) — the most intricate zoom integration anywhere; adaptive `dtick`/`tickformat` from a `plotWidth/50` tick budget.
- **StationTripsChart / RollupTripsChart**: same stacked-bar/date-axis shape; `RollupTripsChart` bar `width: binMs` tracks server rollup bin, `hoverFormatFor(binMs)`; `hovermode` `'x'` (plain) in StationTrips.

### crashes (`~/c/hccs/crashes/www/src`)

*(Updated 2026-12-17 from [crashes-gaps.md](./done/crashes-gaps.md); line numbers below are from the August audit and have moved.)*

Shared `lib/plot-wrapper.tsx`: full pltly event surface incl. **`onClickAnnotation`/`onHoverAnnotation`/`onUnhoverAnnotation`** (`:101-103`), `fadeInactiveAxis`, `activeStyle`/`inactiveStyle`. Legends split native vs app-rendered (`useLegendPin` + `LegendItem`).

- **FatalitiesPerYearPlot** (998 lines): stacked bars by victim type + **ghost-bar projected-remainder set** sharing `legendgroup` (`texttemplate '%{y}*'`); invisible scatter "total" hover trace; 12-mo line; population line on **`yaxis2`** (`overlaying`, `'~s'` ticks, `rangemode:'tozero'`); above-bar total annotations with **container-width-adaptive font**; `dragmode:false`; DOM reach-in to `.hoverlayer g.legend` (`:264`); `marker.pattern` hatching on projected bars; By-Month mode (date `M3`/`M6`/`M12`); the population line is on `yaxis2` in both modes.
- **FatalitiesByMonthBarsPlot**: grouped bars per year, selectable colorscale, runtime legend-position switch (right↔bottom), `activeStyle` ≡ path's.
- **HomicidesComparisonPlot**: grouped bars + ratio line on `yaxis2`; **`useAlignedDualAxes`** (matched gridlines — genuinely hard dual-axis requirement, `:168`); rect tint-band `shapes` + ⚠ annotations wired to annotation click/hover (`annotations/plot.ts:40-49`); `xaxis.domain`, `yaxis.title.standoff`, inline active-trace text/width/`zorder`. Its `fadeInactiveAxis` is a no-op (no native legend, no active trace passed).
- **YtdDeathsPlot**: ~25 year-lines on a shared reference-year date axis; dashed-future segments via `legendgroup` shadows; **spikes** (`spikemode:'toaxis+across'`, only use anywhere); dotted "today" vline shape; synthetic-wheel DOM hack to scroll plotly's native legend (`:535-556`); `activeStyle` by dotted-path key (`'line.width'`); trailing-365-days default mode; `hovermode:'x'` + `hoverdistance:-1` + `hoverinfo:'none'` with `useCustomHover` in every mode.
- **CrashPlot** (1119 lines): stacked bars (barmode dropped to `undefined` when 1 trace so `textposition:'outside'` works — plotly bug); WCAG-luminance per-bar label contrast; manual above-bar annotations (same bug); **per-trace `uid` to defeat `Plotly.react` SVG reuse** (`:66, :884-886`); `barnorm:'percent'` in percent mode; `layout.revision`; annotation click/hover events.
- **VictimSeverityPlot** (currently unmounted): only bubble chart (`marker.sizemode:'area'`), only `autorange:'reversed'`, only `hovermode:'closest'`.
- **HarmonizationPage**: only **horizontal bars** (`orientation:'h'`) + **`hovermode:'y unified'`**; paper-ref dotted line shape. A second chart is a three-way stacked bar.
- **`/njdot/portal`** (two charts): `line.shape:'hvh'`, a legend above the plot.
- `<b>` in `hovertemplate` (4 charts).
- Dead code: `lib/plot.tsx` (767 lines) has the only `dragmode:'zoom'` + relayout-capture path — unreachable (no caller passes `filter`). Don't port.

## Rolled-up punch list

### (a) Core — a replacement renderer must have

- `bar`: stacked / grouped / overlay / relative, vertical + horizontal, data-unit widths, `bargap:0`, text labels (`texttemplate`, inside/outside/auto, `cliponaxis`, `constraintext`, `textangle`), per-bar colors + `marker.line`
- `scatter`: lines / markers / text modes, `line.dash/width/color`, shadow-trace patterns (`legendgroup` + `showlegend:false` + `hoverinfo:'skip'`)
- Date x-axes: `dtick` (`1`/`'M1'`…`'M12'`), `tickformat`/`hoverformat` (d3-time-format equivalents), `tickangle`; array ticks (`tickvals`/`ticktext`); numeric `tickformat` (`.0%`, `+.0%`, `~s`, `.2s` — d3-format); `rangemode:'tozero'`, explicit ranges, `automargin`
- `fixedrange` as default posture
- `hovermode: 'x unified'` (+ `'x'`, `'y unified'`, `'closest'` variants), themed hoverlabel, `hovertemplate` subset (`%{y:,.0f}`, `%{customdata}`, `%{fullData.name}`, `<extra>`)
- Legends: native-equivalent horizontal-below + vertical-right with `legendrank`/`traceorder:'reversed'`/`entrywidth`, and the app-rendered React path; solo/fade machinery (`soloMode 'fade'|'hide'`, `fadeOpacity`, `activeStyle`/`inactiveStyle`, `externalActiveTrace`, `visible:'legendonly'`)
- Theming: transparent backgrounds, light/dark via CSS (a major SVG-backend win — plotly needs JS-side re-theming)

### (b) Used in 1–2 places (needed, but schedulable)

- x-only **drag-pan** + controlled range → app state (ctbk ×3, awair; tomat's `onRelayout`→URL); `uirevision` semantics become moot with a controlled `xDomain` prop (built as `xRange` / `onXRangeChange`)
- `yaxis2` overlaying/right (path ×1, crashes ×2, jc-taxes, apvd, awair) + **aligned dual-axis gridlines** (crashes)
- `shapes`: paper/data-ref lines + rect bands; annotations: free-positioned + connectors (`repelLabels`), adaptive font, click/hover events
- Spikes (crashes YtdDeaths); bubble sizing (`sizemode:'area'`, unmounted); reversed axis; `zorder`; `linkedTraces`; colorscale sampling (`getColorAt`)
- Log axes (tomat, apvd — zero in the hccs three)
- `heatmap` + `bar` marginals, `scattergl` (tomat only); `pie` (380nwk only)

### (c) Used nowhere (verified) — cut from scope

`rangeslider`, `rangeselector`, `scrollZoom:true`, modebar, `staticPlot`, box/lasso select, `plotly_click`/`plotly_selected` (React consumers), subplots/`grid`/`xaxis2`-as-panel, `layout.images`, `categoryorder`, `barnorm`, animation (`frames`/`sliders`/`updatemenus`/`transforms`), histogram/box/violin/contour/geo/mapbox/sankey/treemap/3D/polar, WebGL in the hccs three, double-click autorange (live code). Percent-stacking is pre-normalized data + `.0%` ticks; pies in path are hand-rolled SVG in Leaflet; heatmaps in crashes are deck.gl.

**Bottom line**: cartesian bars + lines/markers/text, date & array-tick axes with d3-format ticks, unified hover, shapes/annotations, one overlaying y-axis, and the existing legend machinery = **100% of what path/ctbk/crashes render today**. The only stateful interaction to build is x-drag-pan with a controlled domain. tomat (heatmap/scattergl/log) and 380nwk (pie) extend the tail; ire and oa/automation stay on plotly.
