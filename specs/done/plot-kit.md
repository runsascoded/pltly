# Plot kit: fitted ticks, plot modes, # / %, value labels, legend placement and click mode

**Status (2026-12-31): done.** Shipped 2026-12-26, the toggles as options; path and hbt adopted it ([Consumers](#consumers-to-notify)). tk built the shared `Seg` as `tk-toggle` ([`controls.md`](controls.md), superseded), so instead of `ModeToggle` etc., pltly gives each toggle's options in the shape `tk-toggle`'s `Toggle` takes: `modeToggleOptions`, `valueToggleOptions`, `labelToggleOptions` and `legendModeToggleOptions` ([`plot-toggles.tsx`], in `pltly/react` and `pltly/react/svg`), and an app draws them with its own `Toggle`, so pltly needn't depend on tk. See [As built](#as-built) for what differs from the apps' copies.

## Problem

path (`~/c/hccs/path/www`) and hbt (`~/c/hccs/hbt/www`) look and behave alike, and each now carries its own copy of the same plot helpers. hbt copied path's on 2026-12-19, keeping their APIs, so both can switch to pltly's with little more than import changes. Without a shared home, each plot drifts into a special case:
- hour and year ticks rotate or crowd on phones;
- each plot offers a different subset of stacked / grouped / lines and counts / %;
- legends sit at a fraction of the plot's height below the axis, so the gap to the tick labels varies with the plot's height.

pltly's existing `narrowYearTicks` ('yy at -45°) predates this and is superseded by `yearTicks` below.

## What moves

| Piece | path | hbt | Into |
|---|---|---|---|
| `fitTicks(n, width, options, { measure, minSpacing, gap })`: the first of a ladder of tick options whose labels fit unrotated. hbt added `TickOption.start` (first ticked slot). | `src/ticks.ts` | `src/lib/ticks.ts` | `pltly/plotly` |
| `hourLabel`, `hourTicks(width)`: "12a 1a …", then every 2nd / 3rd hour, then "12a 2 4 … 12p" | `src/hour-of-week.ts` | `src/lib/ticks.ts` | `pltly/plotly` |
| `yearTicks(first, last, width, span)`: 'yy every 1 / 2 / 5 / 10 … years on round years; across two centuries, the first tick and the new century's first in full ("1975 '80 … 2000 '05") | | `src/lib/ticks.ts` | `pltly/plotly` |
| `usePlotAreaWidth(ref)`: the `xy` subplot's px width, re-measured on re-render and resize | `src/usePlotAreaWidth.ts` | `src/lib/usePlotAreaWidth.ts` | `pltly/react` |
| `iconShapes(mode, show)`, `iconSvg`, `SeriesIcon`: stacked / grouped / lines icons, and SOLO / HIGHLIGHT in each mode | `src/series-icons.ts`, `src/SeriesIcon.tsx` | `src/lib/series-icons.ts`, `src/components/SeriesIcon.tsx` | `pltly/react` (shapes in `pltly/core`) |
| `PlotMode`, `resolveMode(requested, allowed)`; `modeParam` (`l` / `s` / `g`) | `src/series-order.ts` | `src/lib/plot-modes.ts` | `pltly/core` (the codec as plain `encode` / `decode`, so pltly needn't depend on use-prms) |
| `seriesTraces(x, series, { mode, value, pctOf, unit })`: traces for stacked / grouped / lines, as counts or % (of each x's total, or each series' peak); hover labels show both; returns `barmode` and the y axis format (`~s` ticks: "30k", "1.5M") | | `src/lib/series-traces.ts` | `pltly/plotly` |
| `legendRows(names, width)`, `legendBelow({ names, plotWidth, plotHeight, below })`: a horizontal legend a fixed px under the plot area, and the bottom margin that holds it (rows estimated as Plotly wraps them) | | `src/lib/legend.ts` | `pltly/plotly` |
| `ModeToggle`, `ValueToggle`: built as `modeToggleOptions`, `valueToggleOptions` ([As built](#as-built)) | `src/ModeToggle.tsx` (MUI) | `src/components/PlotToggles.tsx` (hbt `Toggle`) | `pltly/react`, options for tk's `tk-toggle` ([`controls.md`](controls.md)) |
| Value labels: `LabelMode` (`off` / `in` / `out`), `labelModes(mode, value, pctOf)` (which apply: none for lines; stacked % has no "above", as every total is 100%), `labelParam` (`0` / `i` / `o`). `seriesTraces` takes `labels`, `plotWidth`, `plotHeight`: inside labels via `textposition: 'inside'` + layout `uniformtext: { mode: 'hide', minsize: 8 }` (Plotly drops what won't fit and picks a contrasting ink per bar); grouped "above" via `textposition: 'outside'`, rotated -90° when the widest label is wider than a bar; stacked "above" as one annotation per total. On narrower bars, see [`narrow-bar-labels.md`](narrow-bar-labels.md). Plotly doesn't autorange for outside text, so the y range grows by the labels' px height. | | `src/lib/plot-modes.ts`, `src/lib/series-traces.ts` | `pltly/plotly` (+ `labelModes` in `pltly/core`) |
| `fmtNum` ("17k", "9.6k", "405k", "1.5M": whole units from 10 up), `fmtPct` ("40%", "4.5%") for labels and legend totals | | `src/lib/fmt.ts` | `pltly/core` |
| `LabelToggle`, built as `labelToggleOptions`, with `LabelIcon`s (two bars; a dash inside, or above). Takes `seriesTraces`' `labelOptions` (or `labelOptions(mode, value, pctOf, unfit)` from `pltly/core`): always all three buttons, those the plot can't draw disabled, keeping a tooltip that says why ("lines have no value labels", "every stack is 100%", "the bars are too narrow here"); see [`stable-label-options.md`](stable-label-options.md) | | `src/components/PlotToggles.tsx` | `pltly/react` |
| Legend click mode: `LegendMode` (`solo` / `highlight`), `legendModeParam` (`s` / `h`), `FADE_OPACITY` 0.4, mapped to `Plot`'s `soloMode: 'hide' \| 'fade'` + `fadeOpacity`. `LegendModeToggle`, built as `legendModeToggleOptions(plotMode, colors)`: two exclusive buttons, SOLO / HIGHLIGHT icons in the chart's plot mode (hbt's one-button `'switch'` variant stays the app's) | `LegendModeToggle` (MUI), `hl` param | `src/lib/plot-modes.ts`, `src/components/PlotToggles.tsx` | `pltly/react` (+ codec in `pltly/core`) |
| Icon colors: `SeriesIcon`'s `colors` is a per-series map (default: the icon palette) or `'mono'` (currentColor at opacities 1 / 0.6 / 0.35, faded series at × the fade) | | `src/lib/series-icons.ts`, `src/components/SeriesIcon.tsx` | `pltly/react` |

Legend drag-reorder is shared too (`onTraceReorder`, on both backends; [`legend-drag-click.md`](legend-drag-click.md)). Not shared: path's series order (`?ho` permutation params) and peak / trough value labels (`hourlyMarks`). They could follow once hbt adopts them.

## As built

Same APIs as hbt's copies, so switching is mostly import changes. What differs:

- **Toggles are options, not components.** hbt's `ModeToggle`, `ValueToggle`, `LabelToggle` and `LegendModeToggle` become `modeToggleOptions(modes)`, `valueToggleOptions({ pctOf })`, `labelToggleOptions(labelOptions)` and `legendModeToggleOptions(plotMode, colors)`: the same text, icons and tips (hbt's `tooltip` is `tip`), drawn with `<Toggle options={…} />`. `ModeToggle`'s "nothing for one mode" stays the app's call, as does `LegendModeToggle`'s one-button `'switch'` variant.

- **`legendBelow` reserves 13px more** (12px for two rows). Plotly's legend needs 10px around its rows, and automargin keeps up to 12px below it, so hbt's margin was always about 10px short, and plotly took the difference out of the plot area: 270px instead of 280. Now the plot area is exactly `plotHeight`, whatever the legend's row count.
- **`<Plot>` follows its container's size.** Found with `legendBelow`, whose rows change the figure's height: plotly measures its container on the first draw and on window resizes only, so a new `style.height`, or a container that narrowed by itself, left the figure at its old size. [`usePlotlyAutosize.ts`] makes the next `Plotly.react` measure again, and redraws when the container changes without a render. The SVG backend already did.
- **`usePlotAreaWidth` works on both backends**, and takes an optional `initial` width (path's and hbt's copies differed only in that guess).
- **`yearTicks` skips steps with no round year in range**; hbt's could return no ticks on a short, narrow axis (2001–2004 at 30px).
- **`seriesTraces` takes `bargap`** (default 0.2, plotly's), so labels are fitted to the bars as drawn. hbt's `HourlyChart` sets 0.15.
- **Codecs** are `{ encode, decode }` objects (`UrlCodec`), which is use-prms's `Param` shape. Unknown values decode to the default.
- **Renamed**, since pltly's exports are shared: hbt's `fractions` → `seriesFractions`, `Series` → `PlotSeries`, `FADED` → `ICON_FADE`, `Shape` → `IconShape`, `IconMode` → `PlotMode`.
- **`LabelIcon`** is exported beside `SeriesIcon`.
- **Label coverage** (2026-12-27, from crashes, [`bar-label-coverage.md`](bar-label-coverage.md)): which bars get a label, beside `LabelMode`'s where. `LabelCoverage` (`none` / `highs` / `all`), `labelCoverageParam`, `labelCoverageOptions(mode)` (`pltly/core`), `labelCoverageToggleOptions` (`pltly/react`), and `barLabels(series, coverage)` (`pltly/plotly`), which fills in grouped bars' text and placement, the layout keys (`all`: labels give way, on the SVG backend), and the top margin they need. Standalone, not a `seriesTraces` option yet.
- **SVG backend**: `seriesTraces` uses `uniformtext` and rotated annotations, which it now draws ([svg-backend.md](../svg-backend.md#uniformtext-rotated-annotations)).
- `narrowYearTicks` is deprecated. `getResponsiveTicks` stays: it picks `dtick`s for date and number axes, which `fitTicks` doesn't cover.

Demo: `demo/plot-kit.html`, both backends side by side, with width, mode, value, label and legend controls. Tests: unit tests by each file, [`plot-kit.spec.ts`], and 6 scene-parity fixtures. `legendRows` is checked against [`legend.ts`], the port of plotly's layout, at 12 widths.

[`usePlotlyAutosize.ts`]: ../../src/react/usePlotlyAutosize.ts
[`plot-kit.spec.ts`]: ../../e2e/plot-kit.spec.ts
[`legend.ts`]: ../../src/svg/legend.ts
[`plot-toggles.tsx`]: ../../src/react/plot-toggles.tsx

## Beyond plots: sections and share cards

Not pltly's. The page plumbing every HCCS data site repeats goes in the `site` package of the shared-libraries repo proposed in njt's [`specs/harmonize-pipelines.md`](https://github.com/hudcostreets/njt/blob/main/specs/harmonize-pipelines.md) (in the `hudcostreets` org; name still open). From hbt, as of 2026-12-19:
- **Section spy:** `use-prms/sections` already holds `useSectionSpy`, `jumpToSection` and `SectionLink`. Still copied per app (njt's copies are byte-identical to hbt's): `SectionSpy.tsx`, `useRevealAtSection.ts`, and `index.html`'s inline script that hides `<html>` while a `?p=` or hash link scrolls into place. Those could move into use-prms instead, next to `useSectionSpy`.
- **Legacy params:** `canonicalSearch` (`src/lib/canonical-search.ts`) rewrites old links' params on load and in the Worker's unfurls.
- **Share cards:** each app's Worker rewrites OG meta per page and section (HTMLRewriter), renders a card at a canonical URL (non-default params + a data version `v`), and caches it in `caches.default`. path and crashes draw hand-built SVG through resvg; hbt and njt use Satori (`workers-og`).
- **Tooltip, Toggle:** floating-ui wrappers, copied hbt → njt.

## Notes

- **Toggles keep a fixed set of options.** One that doesn't apply in the current state is disabled, with a tooltip saying why, never removed. A toggle that drops options changes the row's width, which moves the buttons under the cursor: in hbt, clicking `%` dropped "Above", and `#` / `%` jumped. `labelOptions` gives the label toggle's; any toggle pltly ships ([`controls.md`](controls.md)) follows the same rule.
- `fitTicks` assumes `TICK_CHAR_PX` 7.6 per character (12px Open Sans). A `measure` backed by a canvas `measureText` would be exact; the estimate has held up on path's and hbt's axes.
- `legendRows` uses 5.7px per character of the 11px legend font and Plotly's item layout (40px of symbol and padding per item, 5px between, equal columns of the widest item once it wraps). Underestimating rows lets Plotly's automargin grow the bottom margin at the plot area's expense; overestimating leaves a gap under the legend.
- `usePlotAreaWidth` feeds tick density and legend rows, which change the plot's height, not its width, so it settles in one pass.

## Consumers to notify

- path: `~/c/hccs/path/www`. The toggles: adopted (path `9044f8b`, local; dist `ed6fa51`), with plot notes (`cb26455`).
- hbt: `~/c/hccs/hbt/www`. The toggles: adopted (hudson-transit `5ec6648`, deployed; dist `ed6fa51`): pltly's options in hbt's own `Toggle`, its `tooltip` renamed `tip`, its own tables and `LabelIcon` gone.
