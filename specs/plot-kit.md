# Plot kit: fitted ticks, plot modes, # / %, value labels, legend placement and click mode

## Problem

path (`~/c/hccs/path/www`) and hbt (`~/c/hccs/hbt/www`) look and behave alike, and each now carries its own copy of the same plot helpers. hbt copied path's on 2026-12-19, keeping their APIs, so both can switch to pltly's with little more than import changes. Without a shared home, each plot drifts into a special case:
- hour and year ticks rotate or crowd on phones;
- each plot offers a different subset of stacked / grouped / lines and counts / %;
- legends sit at a fraction of the plot's height below the axis, so the gap to the tick labels varies with the plot's height.

pltly's existing `narrowYearTicks` ('yy at -45°) and `getResponsiveTicks` predate this and are superseded by `yearTicks` below.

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
| `ModeToggle`, `ValueToggle` | `src/ModeToggle.tsx` (MUI) | `src/components/PlotToggles.tsx` (hbt `Toggle`) | `pltly/react`, on the shared `Toggle` from [`controls.md`](controls.md) |
| Value labels: `LabelMode` (`off` / `in` / `out`), `labelModes(mode, value, pctOf)` (which apply: none for lines; stacked % has no "above", as every total is 100%), `labelParam` (`0` / `i` / `o`). `seriesTraces` takes `labels`, `plotWidth`, `plotHeight`: inside labels via `textposition: 'inside'` + layout `uniformtext: { mode: 'hide', minsize: 8 }` (Plotly drops what won't fit and picks a contrasting ink per bar); grouped "above" via `textposition: 'outside'`, rotated -90° when the widest label is wider than a bar (`labelFit`); stacked "above" as one annotation per total. Plotly doesn't autorange for outside text, so the y range grows by the labels' px height. | | `src/lib/plot-modes.ts`, `src/lib/series-traces.ts` | `pltly/plotly` (+ `labelModes` in `pltly/core`) |
| `fmtNum` ("17k", "9.6k", "405k", "1.5M": whole units from 10 up), `fmtPct` ("40%", "4.5%") for labels and legend totals | | `src/lib/fmt.ts` | `pltly/core` |
| `LabelToggle` with `LabelIcon`s (two bars; a dash inside, or above) | | `src/components/PlotToggles.tsx` | `pltly/react` |
| Legend click mode: `LegendMode` (`solo` / `highlight`), `legendModeParam` (`s` / `h`), `FADE_OPACITY` 0.4, mapped to `Plot`'s `soloMode: 'hide' \| 'fade'` + `fadeOpacity`. `LegendModeToggle({ value, onChange, plotMode, variant, colors })`: `variant: 'pair'` (two exclusive buttons, SOLO / HIGHLIGHT icons in the chart's plot mode) or `'switch'` (one HIGHLIGHT on/off button) | `LegendModeToggle` (MUI), `hl` param | `src/lib/plot-modes.ts`, `src/components/PlotToggles.tsx` | `pltly/react` (+ codec in `pltly/core`) |
| Icon colors: `SeriesIcon`'s `colors` is a per-series map (default: the icon palette) or `'mono'` (currentColor at opacities 1 / 0.6 / 0.35, faded series at × the fade) | | `src/lib/series-icons.ts`, `src/components/SeriesIcon.tsx` | `pltly/react` |

Not yet shared: path's series order (`?ho` permutation params), legend drag-reorder ([`legend-drag-click.md`](legend-drag-click.md)), and peak / trough value labels (`hourlyMarks`). They could follow once hbt adopts them.

## Beyond plots: sections and share cards

Not pltly's. The page plumbing every HCCS data site repeats goes in the `site` package of the shared-libraries repo proposed in njt's [`specs/harmonize-pipelines.md`](https://github.com/hudcostreets/njt/blob/main/specs/harmonize-pipelines.md) (in the `hudcostreets` org; name still open). From hbt, as of 2026-12-19:
- **Section spy:** `use-prms/sections` already holds `useSectionSpy`, `jumpToSection` and `SectionLink`. Still copied per app (njt's copies are byte-identical to hbt's): `SectionSpy.tsx`, `useRevealAtSection.ts`, and `index.html`'s inline script that hides `<html>` while a `?p=` or hash link scrolls into place. Those could move into use-prms instead, next to `useSectionSpy`.
- **Legacy params:** `canonicalSearch` (`src/lib/canonical-search.ts`) rewrites old links' params on load and in the Worker's unfurls.
- **Share cards:** each app's Worker rewrites OG meta per page and section (HTMLRewriter), renders a card at a canonical URL (non-default params + a data version `v`), and caches it in `caches.default`. path and crashes draw hand-built SVG through resvg; hbt and njt use Satori (`workers-og`).
- **Tooltip, Toggle:** floating-ui wrappers, copied hbt → njt.

## Notes

- `fitTicks` assumes `TICK_CHAR_PX` 7.6 per character (12px Open Sans). A `measure` backed by a canvas `measureText` would be exact; the estimate has held up on path's and hbt's axes.
- `legendRows` uses 5.7px per character of the 11px legend font and Plotly's item layout (40px of symbol and padding per item, 5px between, equal columns of the widest item once it wraps). Underestimating rows only lets Plotly's automargin grow the bottom margin; overestimating leaves a gap under the legend.
- `usePlotAreaWidth` feeds tick density and legend rows, which change the plot's height, not its width, so it settles in one pass.

## Consumers to notify

- path: `~/c/hccs/path/www` (spec back to it once this ships: swap the local copies for pltly's imports).
- hbt: `~/c/hccs/hbt/www` (same).
