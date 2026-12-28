# Group means picker: all years, a trailing window, or off (defaults and helpers for every by-month plot)

## Context

[`group-mean-lines.md`] gave the SVG backend `layout.groupmeans`: a flat line across each month's bars at the mean over the years shown, or with `window: n`, each year's trailing n-year mean as a point over its bar, joined across the years. Each consumer still builds the rest itself:

- **crashes** (Fatalities by Month, `www/src/njsp/FatalitiesByMonthBarsPlot.tsx`, ~L46 and ~L217–255 on its `svg` branch) has an "Avg" picker, `AVG_MODES = ['all', '10', '5', '3', 'off']` (default `'all'`, kept in `sessionStorage`). For a window it adds the n − 1 years before the first one shown as `legendonly` / `showlegend: false` traces, so a year-range filter doesn't shorten the lines. It also writes each year's hover row from `trailingGroupMeans` as `customdata`, `'%{y}%{customdata}'`, with `' (5-yr avg 37.6)'` or `''`.
- **path** (PATH rides by month on its home page, and bridge and tunnel traffic by month on `/bt`) draws only the flat line, in two plot modes:
  - grouped bars: `groupmeans` with `hovertemplate: 'avg %{groupmean:,.0f}'`;
  - lines (a line per year): a dotted `scatter` trace through `groupMeans(bars)`, named "avg", with a hover row (`www/src/plot-utils.tsx`, `byMonthTraces` / `byMonthLayout`).

  Its Worker draws the same plots as OG cards (`www/worker/og/monthly.ts`, `bt.ts`), with means from its own `monthMeans` copy of `positionMeans`. It has just dropped a per-year exclusion (2020–21 left out of the mean). The user called that a weird, poorly defined variant; `groupmean: false` stays in pltly, but path won't use it.

The user wants every site with these plots to get the implementation and the defaults from pltly, including the choice between a configurable window and the all-time flat line. Each site would then have a picker, a URL param, hover text and labels that work the same everywhere, without copying crashes' code.

## Asks

1. **A mean mode, with a URL codec, in `pltly/core`** (DOM-free, so Workers can import it), beside `modeParam` / `labelParam`:
   - `type MeanMode = 'all' | '10' | '5' | '3' | 'off'` (string values, like `ToggleOption`'s), or a more general `'all' | 'off' | \`${number}\``; pltly's call. Defaults: `MEAN_MODES` in crashes' order, `'all'` first and the default.
   - `meanParam: UrlCodec<MeanMode | null>`: absent means the plot's default. Choose short codes, e.g. `3` / `5` / `10`, and `0` for off.
   - `resolveMeanMode(requested, allowed)`, like `resolveMode`.
   - `meanLabel(mode)`: `'avg'` / `'5-yr avg'`, for legends, hover text and cards.
   - The means' math, importable without `pltly/svg`: `positionMeans` / `trailingMeans`, or a values-level helper (`seriesMeans(values: (number | null)[][], mode)` → per series per point), so a Worker card draws the same numbers as the page.
2. **Toggle options in `pltly/react`** (`plot-toggles.tsx`): `meanToggleOptions(modes)` → `ToggleOption<MeanMode>[]`. Text such as "All yrs", "10 yr", "5 yr", "3 yr", "Off"; tips such as "Each month's mean over the years shown" and "Each year's mean with the 4 before it". An app renders them with its own toggle, as it does the mode toggle.
3. **A figure helper** that turns a site's year traces (one per year, in order) and a mode into the figure, i.e. what crashes does by hand:
   - Input: the n − 1 years before the first shown, as values. Output: those as `legendonly` / `showlegend: false` traces.
   - `layout.groupmeans`: `window` for a trailing mode, `visible: false` for `'off'`, theme-following colors unless given.
   - Hover: the flat mean in the unified title (`'avg %{groupmean:<fmt>}'`); with a window, each year's row as `'%{y} (5-yr avg %{groupmean:<fmt>})'`, with the parenthetical left out where a year has no mean. The number format is a parameter. A template feature that drops a missing `%{groupmean}`'s text would remove crashes' `customdata` workaround.
4. **Lines mode too.** path draws the same data as a line per year, which `groupmeans` (bars only) doesn't cover; the helper (or `groupmeans` for scatter traces sharing positions) should give it the mean:
   - `'all'`: a dotted line through each month's mean, with a hover row (path's today).
   - A window: proposed, one dotted line through the latest n years' mean at each month (the last year's trailing mean, the right end of the bars' trailing lines), named `'5-yr avg'`. Each year's hover row still shows its own trailing mean. A line per year's trailing mean would double the lines. pltly's call.
5. **Docs**: `svg-backend.md`'s "Group means" section and a gallery example with the picker (grouped and lines).

## Consumers, after this lands

- **path**:
  - adds the picker to both by-month plots (URL param `?ma`, path's choice) and replaces `byMonthTraces`' mean code;
  - its cards follow `?ma` with the core helpers;
  - drops `monthMeans`.
- **crashes**: replaces `AVG_MODES` / `AVG_LABELS`, its prior-years traces and its `customdata` hover with the helper; it keeps its own storage, or moves to the URL codec.

## Not in scope

- Per-trace exclusion (`groupmean: false`) is unchanged.
- Stacked bars (unsupported by `groupmeans`).

[`group-mean-lines.md`]: done/group-mean-lines.md
