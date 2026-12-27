# Group mean lines: a line across each group of grouped bars, at the group's mean (from crashes, wanted by path)

## Status

- **Phase 1 (done)**: `layout.groupmeans` flat lines over grouped bars, from pltly's bar layout; theme-aware default colors; `legendonly` traces and missing values left out of the mean, `groupmean: false` traces too (still spanned); `groupmeans.hovertemplate` on the unified title, `%{groupmean}` in `unifiedhovertitle` and bar `hovertemplate`s; `groupMeans(data, opts)`; lines stay put when a legend item is hovered or pinned (also with `activeStyle` widths and `soloMode: 'hide'`). crashes' by-month fixtures and gallery charts use it.
- **Phase 2**: the trailing `window` mode, and its per-row hover mean.

## Context

Two sites draw the same thing over `barmode: 'group'` charts that have a bar per year in each month:

- **crashes** (Fatalities by Month, `www/src/njsp/monthAvgLines.ts`, commits `af1b7f2cb0`, `89ddc5ae64`, `609ff098d8`) draws:
  - by default, a flat line across each month's group at that month's mean over the years shown;
  - or, from an "Avg" picker, a trailing 3/5/10-year average, as a line through a point over each year's bar.

  The lines are white over a dark underlay in dark mode, and dark over a light one in light mode, so they read over purple and yellow bars alike. With the flat lines, the hover box's title adds the month's mean ("Feb · avg 38.7"); with a trailing window, each year's row adds its own ("'24 : 51 (5-yr avg 37.6)").
- **path** (pa.hccs.dev) wants the flat lines on its two month-by-year charts: average daily PATH rides by month (home page, `MonthlyPlots.tsx`, 15 years) and bridge and tunnel traffic by month (`/bt`, `BTMonthlyPlot` in `BridgeTunnel.tsx`, 16 years). The user asked whether pltly should factor this out and expose it rather than path copying crashes' module. It should.

crashes' module redoes bar geometry by hand: `1 - bargap` of each category slot, split evenly among the traces in trace order. That geometry is pltly's (`src/svg/bars.ts`, `barCrossTraceCalc`), and the copy ignores `bargroupgap`, `offsetgroup`, explicit `width` / `offset`, hidden traces and horizontal bars. Each site also recomputes the values from its own rows, though they're already in the traces.

## Asks

1. **A declarative option, drawn by pltly**, e.g. `layout.groupmeans` (the name is your call):
   - `{ show: true, window?: number, years?: …, line?: { color, width }, underlay?: { color, width } }`.
   - Without `window`: one flat line per position (category or value) across its group, at the mean of the visible bar traces' values there.
   - With `window: n`: per trace, the mean of that trace and the `n - 1` traces before it in trace order, at that position. It's a point over that trace's bar, joined across consecutive traces; a missing value breaks the window (crashes' `trailingMonthAvgs` rule). A window can reach back into traces that aren't drawn (crashes counts years before the first shown one), so a way to supply them may be needed, e.g. `groupmeans.extra` values per position. Your call.
   - Missing values (a month not yet reported) are left out of the mean, and a position with no values gets no line.
   - Visibility: a `visible: 'legendonly'` trace drops out of the mean, so hiding years in the legend changes the lines. Make it an option if you'd rather default to all traces.
   - Pinning or hovering a trace in the legend leaves the lines alone.
   - The lines are drawn above the bars (like `layer: 'above'` shapes), with no hover rows and no legend items.
   - Defaults for `line` / `underlay` that work in both themes, like crashes' (white 0.9 over black 0.5 in dark; black 0.8 over white 0.7 in light). How pltly knows the theme is your call; a site can always pass colors.
2. **The hover box**: an opt-in way to put the mean in the unified hover title ("Feb · avg 38.7"), and with a window, on each trace's row. This could be a `%{groupmean}` (or similar) variable in `xaxis.unifiedhovertitle.text` and in `hovertemplate`, so sites format it themselves.
3. **Pure helpers exported too**, DOM-free, for sites that want the numbers elsewhere (a table, or a subtitle like "Feb is lowest"): e.g. `groupMeans(data, layout)` → per position `{ pos, mean, n }`, and `trailingGroupMeans(data, layout, window)`. Lines that sites draw themselves (`groupMeanShapes(...)`) are optional once (1) exists.
4. Geometry from pltly's own bar layout: a flat line spans the group's bars, `p0` of the first to `p1` of the last, wherever `bargap`, `bargroupgap`, `width`, `offset` and `offsetgroup` put them. A trailing point sits at its bar's center. Horizontal bars (`orientation: 'h'`) get vertical lines, or are left unsupported and say so.

## Consumers

- **crashes** replaces `monthAvgLines.ts` (and the hand-set `bargap` it depends on) with the option, keeping its "Avg" picker (all years / 10 / 5 / 3 / off) and its hover text.
- **path** turns on the flat lines on both month-by-year charts. It may want to choose which years go into the mean: its range includes 2020–21, when ridership collapsed. That's what `years` (or a per-trace `groupmeans: false`) in ask 1 is for.

## Tests

- Unit tests: the means and the line geometry with `bargap`, `bargroupgap`, a hidden trace, missing values, and a trailing window broken by a gap.
- An interaction fixture: hovering and pinning legend items leaves the lines alone; hiding one changes them. Also a hover title with the mean.
- Scene-parity isn't applicable (plotly has no such option); a static `sceneToSvg` snapshot is enough.
