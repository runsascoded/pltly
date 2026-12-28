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

[`group-mean-lines.md`]: group-mean-lines.md

## Done

**`pltly/core`** ([`core/means.ts`]):
- `type MeanMode = 'all' | 'off' | \`${number}\``: any window of 2 or more, not only 10 / 5 / 3. `MEAN_MODES = ['all', '10', '5', '3', 'off']`: crashes' order, with `'all'` first as the default.
- `meanParam`: `a` (all), `0` (off), or the window (`5`). A missing or unknown value decodes to `null` (the plot's default), as the other codecs do. `meanWindow(mode)` gives the window (`5`), `undefined` for `'all'` and `'off'`.
- `resolveMeanMode(requested, allowed)`, as `resolveMode`.
- `meanLabel(mode, unit = 'yr')`: `'avg'`, `'5-yr avg'`, or `''` for `'off'`.
- The math moved here from `svg/groupMeans.ts`: `positionMeans`, `trailingMeans`, `MeanSeries`, `PositionMean`. `pltly/svg` re-exports them unchanged, and `groupmeans` uses them, so a page's lines and a Worker's card compute the same numbers.
- Values-level helpers, from `(number | null)[][]` (a series per year, a value per month):
  - `seriesMeans(values, mode, prior)`: per series and point, the mean as `groupmeans` draws it. `'all'` gives the position's mean; a window gives the series' trailing mean, with `prior` counted.
  - `meanLine(values, mode, prior)`: the lines mode's line (below).

**`pltly/react`**: `meanToggleOptions(modes, { series, unit, position })` gives "All yrs" / "10 yr" / "5 yr" / "3 yr" / "Off". The tips read "Each month's mean over the years shown", "Each year's mean with the 4 years before it" and "No means". The words are parameters, for plots by season or week.

**`pltly/plotly`** ([`plotly/means.ts`]): `withMeans(traces, { mode, plot: 'group' | 'lines', prior, format = ',.1f', unit, line, underlay, theme, showlegend })` returns `{ data, layout }`, to be spread over the app's layout.
- **Grouped bars:**
  - `'all'` sets `groupmeans: { hovertemplate: 'avg %{groupmean:<format>}' }`.
  - A window sets `groupmeans.window`, and adds the last `n - 1` of `prior` as `legendonly` / `showlegend: false` bar traces before the years (`prior 1` is the year before the first).
  - `'off'` sets `groupmeans.visible: false`.
  - Colors are left to `groupmeans`' defaults (the plot's font over its paper, which follow the theme) unless `line` / `underlay` are given.
- **Lines:** a dotted `scatter` through the means, named by `meanLabel`, with its own hover row (`%{y:<format>}<extra>5-yr avg</extra>`). It is drawn in `theme.font` (`useTheme().theme`, default `LIGHT_THEME`) unless `line.color` is given, with no legend item unless `showlegend`.
  - For a window, this is the proposal: one line through the mean of the latest `n` years at each month, not a line per year. It reaches past years with no value there, so in October–December, which this year hasn't reached, it's the 5 full years before.
- **Hover:**
  - The spec proposed a template feature that drops a missing `%{groupmean}`'s text; I didn't add one. With a window, `withMeans` writes each year's hover rows as per-point `hovertemplate`s, its own template (else `'%{y}'`) with `' (5-yr avg 47.4)'` before any `<extra>`, and none where the year has no mean.
  - plotly takes per-point templates (`arrayOk`), so the rows' means show on both backends; plotly has no `%{groupmean}`. A new template syntax would have been SVG-only.
  - The SVG backend now takes them too: `hovertemplate: string | string[]` in the schema, and `hover.ts#pointOption`, plotly's `castOption`. A point past the array's end gets the default text.
- **Input:** each trace's `x` and `y` may hold any values (an SVG `Trace`'s `Datum`s); anything that isn't a number counts as missing. The output fits both backends' types and the SVG schema (`backend-types.test.ts`).

**Docs**:
- `svg-backend.md`'s group means section: the picker, and per-point templates no longer "not modeled".
- README: "Each month's mean", with table rows in `pltly/core` and `pltly/plotly`.
- CLAUDE.md.
- The gallery: `means-window-bars` and `means-window-lines`, path's rides by month with 5-year means and 2026 through September.
- `demo/means.html`: the mode and mean pickers, and a "From" year, on both backends, with `?m`, `?ma` and `?from` in the URL.

**Tests**:
- `core/means.test.ts`: the codec, labels, `seriesMeans` with and without `prior`, and `meanLine` past a year in progress.
- `plotly/means.test.ts`: each mode for bars and lines; templates per point, with `<extra>`, and per-point arrays in.
- `groupMeans.test.ts`: `withMeans`' figure through `layoutScene`. Each row's mean is the one its line segment is drawn at, the year before counted; `'all'` puts the title's mean in its format; `'off'` draws no lines.
- `hover.test.ts`: per-point templates, and the default text past the array's end.
- `plot-toggles.test.tsx`, `backend-types.test.ts`.
- e2e `means.spec.ts`:
  - On both backends: January's rows with a 5-year window; from 2016, where 2016–18 have no mean and 2021's is unchanged; and lines mode's mean row.
  - The picker on the SVG backend: the pressed button, `?ma` (absent, `5`, `0`, `a`), the line count and the hover title.
- Negative controls:
  - Ignoring `prior` in the rows' means fails 3 unit tests and all 7 e2e tests.
  - Ignoring per-point templates on the SVG backend fails 2 unit tests and the 4 SVG e2e tests; plotly's still pass.
- `pnpm check-consumer` on path and crashes (`svg`): no new errors or failing tests.

**Found along the way**: `themedLayout` makes the paper transparent, so plotly's unified hover box (and the SVG backend's, which follows it) fell back to white behind the theme's light text in dark mode, and every app set `hoverlabel` itself (path, crashes). Fixed in the next commit: `themedHoverLabel` (`pltly/plotly`), which both backends' `<Plot>` apply after the app's layout, gives a unified box `theme.bg` where it would otherwise be white (no `hoverlabel.bgcolor`, a transparent paper and legend). Light mode is unchanged (white), and apps' own `hoverlabel`s win. `means.spec.ts` checks both themes on both backends; with it a no-op, both fail.

[`core/means.ts`]: ../../src/core/means.ts
[`plotly/means.ts`]: ../../src/plotly/means.ts
