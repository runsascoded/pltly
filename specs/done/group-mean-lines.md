# Group mean lines: a line across each group of grouped bars, at the group's mean (from crashes, wanted by path)

## Status

Done (SVG backend): `layout.groupmeans` and the bar trace's `groupmean`, phase 1 (flat lines, hover, helpers) and phase 2 (trailing windows). Documented in [`svg-backend.md`] ("Group means").

## Context

Two sites draw the same thing over `barmode: 'group'` charts that have a bar per year in each month:

- **crashes** (Fatalities by Month, `www/src/njsp/monthAvgLines.ts`, commits `af1b7f2cb0`, `89ddc5ae64`, `609ff098d8`) draws:
  - by default, a flat line across each month's group at that month's mean over the years shown;
  - or, from an "Avg" picker, a trailing 3/5/10-year average, as a line through a point over each year's bar.

  The lines are white over a dark underlay in dark mode, and dark over a light one in light mode, so they read over purple and yellow bars alike. With the flat lines, the hover box's title adds the month's mean ("Feb · avg 38.7"); with a trailing window, each year's row adds its own ("'24 : 51 (5-yr avg 37.6)").
- **path** (pa.hccs.dev) wants the flat lines on its two month-by-year charts: average daily PATH rides by month (home page, `MonthlyPlots.tsx`, 15 years) and bridge and tunnel traffic by month (`/bt`, `BTMonthlyPlot` in `BridgeTunnel.tsx`, 16 years). The user asked whether pltly should factor this out and expose it rather than path copying crashes' module. It should.

crashes' module redoes bar geometry by hand: `1 - bargap` of each category slot, split evenly among the traces in trace order. That geometry is pltly's (`src/svg/bars.ts`, `barCrossTraceCalc`), and the copy ignores `bargroupgap`, `offsetgroup`, explicit `width` / `offset`, hidden traces and horizontal bars. Each site also recomputes the values from its own rows, though they're already in the traces.

## As built

### `layout.groupmeans` (pltly's; plotly ignores it)

```ts
groupmeans?: {
  visible?: boolean                 // default true
  window?: number                   // unset: flat lines; n ≥ 1: trailing n-trace means
  line?: { color?, width?, dash?, opacity? }       // default: font color, 2, solid, 0.9
  underlay?: { color?, width?, opacity? }          // default: paper color, line.width + 2, 0.6; width 0: none
  hovertemplate?: string            // joins a unified box's title: 'avg %{groupmean:.1f}'
}
```

and on bar traces, `groupmean?: boolean` (default `true`): `false` leaves the trace out of the means and windows; its bars are still drawn, and spanned by the flat lines.

- **Flat** (no `window`): at each position, a line from the group's first bar's `p0` to its last's `p1` (`barCrossTraceCalc`, so `bargap`, `bargroupgap`, `width`, `offset`, `offsetgroup` all count), at the mean of the drawn bars' values there. The span covers every drawn bar at the position, `groupmean: false` ones and missing values' slots included. `legendonly` traces and missing values are left out of the mean; a position with no values gets no line.
- **Trailing** (`window: n`): per drawn bar, the mean of its value and those of the `n - 1` counted bar traces before it at its position, as a point at its bar's center, joined to the next drawn trace's point there. "Counted": `type: 'bar'`, not `visible: false`, not `groupmean: false`, in data order, `legendonly` included. That's how the years before the first one drawn are supplied (ask 1's `extra`): as `legendonly` traces with `showlegend: false`. A missing value, or too few traces before, leaves no point and breaks the line.
- **Drawn** over the shapes above, in their own layer (`scene.groupMeans.lines`, `<g class="pltly-groupmeans">`), under bar labels with `bartextlayer: 'above'`. No hover rows, legend items or autorange. Per (xaxis, yaxis, orientation) group of bars; horizontal bars get vertical lines; log value axes work. `barmode: 'stack'` / `'relative'` are unsupported (strict mode throws `UnsupportedFeatureError('layout.groupmeans', …)`, else it's reported and no lines are drawn).
- **Theme**: the defaults are the font's color over the paper's, so they follow `--pltly-text` / `--pltly-paper-bg` (dark over light in light mode, light over dark in dark mode). crashes' exact colors (white 0.9 over black 0.5 in both themes) are an explicit `line` / `underlay`.
- **Legend interactions leave the lines alone**: `<SvgPlot>` lays out the unstyled figure's lines and passes them to the styled layout (`LayoutSceneOpts.groupMeans`), so an `activeStyle` that narrows the active trace's bars doesn't pull them in. Under `soloMode: 'hide'` they come from the figure with every trace. Toggling a trace to `legendonly` does move them.

### Hover

- `groupmeans.hovertemplate` joins a unified box's title, after the x label (or `unifiedhovertitle`'s text) and a `' · '`, where the position has a mean: `Feb · avg 38.7`.
- `%{groupmean}` is the position's flat mean in `xaxis.unifiedhovertitle.text`, so a site can format the whole title: `'%{x}: avg %{groupmean:.1f}'`.
- In a bar trace's `hovertemplate`, `%{groupmean}` is its point's mean: the trailing one with `window` (`'%{y} (5-yr avg %{groupmean:.1f})'`, crashes' rows), else the flat one. Hover events' points carry it as `groupmean`.
- A missing mean renders as `-` (the template fallback).

### Pure helpers (`pltly/svg`)

- `groupMeans(data, { xaxis?, yaxis?, orientation? })` → `{ pos, mean, n }[]` per position, over drawn bar traces in the means (first-appearance order; dates by time).
- `trailingGroupMeans(data, window, opts?)` → `{ trace, means: (number | null)[] }[]`, one per counted trace, by point.
- Under them: `positionMeans(series)`, `trailingMeans(series, window)`, `groupMeanCalc(traces, window?)` (segments and hover means from laid-out `BarDatum`s).
- No `groupMeanShapes` for the plotly backend: the option covers the SVG backend, and plotly-backend sites can build shapes from `groupMeans`.

### Departures from the asks

- `visible` instead of `show`; per-trace `groupmean: false` instead of `years` (path's 2020–21).
- `extra` values for undrawn traces: `legendonly` + `showlegend: false` traces instead, which keep the values in the figure and in hover data.
- The window's segments join consecutive *drawn* counted traces; a `groupmean: false` trace between two drawn ones is skipped by the line and by the windows.

## Consumers

- **path**: on both month-by-year charts (SVG backend via `pltly/react/svg`):
  ```ts
  data: years.map(year => ({ type: 'bar', name: String(year), x: MONTHS, y: values(year), ...(year === 2020 || year === 2021) && { groupmean: false } })),
  layout: { barmode: 'group', hovermode: 'x unified', groupmeans: { hovertemplate: 'avg %{groupmean:,.0f}' } },
  ```
  `groupmean` isn't in plotly.js's types, so traces typed as plotly's `Data` need pltly's `Trace` type or a cast.
- **crashes**: replaces `monthAvgLines.ts` (and its hand-set `bargap`) with `groupmeans` (its "Avg" picker sets `window`, or `visible: false` for off), the years before the first shown as `legendonly` / `showlegend: false` traces, and its hover text as templates. pltly's by-month fixtures and gallery charts already draw its lines this way.

## Tests

- `src/svg/groupMeans.test.ts`: `positionMeans`, `groupMeans` (drawn only; `legendonly`, `groupmean: false`, `visible: false`, other axes, scatter left out; dates; numeric strings; horizontal), flat lines (`bargap` / `bargroupgap`, `legendonly`, `groupmean: false`, colors and dash, no underlay, off, stack, axes unchanged, horizontal), hover (title, `unifiedhovertitle`, rows, events), `trailingMeans` (a gap, too few before), `trailingGroupMeans`, trailing lines (a `legendonly` year counted, a missing value breaking the line) and their rows.
- `src/svg/SvgPlot.test.tsx`: paint order (under bar labels), lines unchanged when pinning with an `activeStyle` width and under `soloMode: 'hide'`.
- e2e `svg-group-means.spec.ts`: `by-month-means` (hover and pin leave the lines alone, hiding '25 moves them, the title's mean), `by-month-trailing` (segment count, pinned, each row's mean); `svg-bar-coverage.spec.ts` (labels over crashes' lines).
- Gallery: `bars-coverage-highs`, `bars-coverage-all`, `bars-coverage-all-26` snapshots draw crashes' lines with `groupmeans`.

## Not covered

- The plotly backend draws no lines (plotly ignores the keys).
- Stacked / relative bars.
- A per-position mean in the title for trailing windows is the flat mean (each row has its own).

[`svg-backend.md`]: ../svg-backend.md
