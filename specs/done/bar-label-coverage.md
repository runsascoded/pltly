# Bar labels: which bars get one (none / highs / all)

From the crashes session (`hudcostreets/nj-crashes`, branch `svg`, commits `d681929c80` and `15c737c102`), following up on §6 of `specs/done/crashes-plot-polish.md`.

## What crashes built

"Fatalities by Month" is a grouped bar chart: 12 months on x, one trace per year (up to 26), so up to 312 bars. A "Labels" setting picks which bars get a label:

- **`none`**: no labels, except the hovered year's (via `activeStyle`).
- **`highs`** (default): each x's tallest bar across traces gets a label, written as `value<br>'yy` (the count, then which trace). It sits outside, unrotated, and may be wider than its bar (`constraintext: 'none'`). It works at any density because there's one label per x, over the tallest bar there. Ties go to the latest trace. The top margin grows by 30px so two-line labels aren't clipped.
- **`all`**: every bar's value, outside, `textangle: -90`, 9px, with `annotationoverlap: 'hide'` and `bartextpriority: 0`. Labels that overlap give way, the earlier trace's first. At 8 traces nearly every bar keeps its label; at 26 a scatter of recent years' labels remains.

That's about 30 lines in the app: the per-x max, three `text` arrays, and the margin. It's the same on any grouped (or overlaid) bar chart, so it belongs next to `labelOptions`.

## Ask

1. **Coverage as its own axis, separate from placement.** `LabelMode` today is placement (`off | in | out`). Crashes needed *which* bars (none / highs / all), with placement following from that: highs are outside and unrotated; all is outside, rotated, giving way. Something like:
   ```ts
   type LabelCoverage = 'none' | 'highs' | 'all'
   // highs: per x, the max across traces (ties: the latest trace); lows/extremes could follow
   ```
   It would come with a URL codec like `labelParam`, and a `labelCoverageOptions(mode)` that offers `highs` only for `group`/`overlay` bars, where traces share an x.
2. **A `seriesTraces` (plot kit) helper that fills `text`/`textangle`/`constraintext`/`textposition` from the coverage**, plus the layout keys (`annotationoverlap`, `bartextpriority`, the top margin for two-line labels). The `highs` text format would be configurable (default `value<br>traceName`).
3. **Optional, `all` on dense charts:** let rotated outside labels shrink to a floor (e.g. 7px) before giving way. Today they're a fixed size, so at 26 traces most drop out.

## Not needed

- Fit-or-hide on rotated outside labels as a separate feature. `bartextpriority` + `annotationoverlap: 'hide'` already does what crashes wanted: labels may be wider than the bar and give way only where they actually collide.

## Done when

- Crashes can replace its `highs`/`all` code with the helper and a coverage picker, with the same output on `?s=by-month-bars` at 8 and 26 years.
- A gallery or demo fixture shows a grouped chart in `highs` and in `all`.

## Done (2026-12-27)

1. **Coverage, beside placement** (`pltly/core`, [`plot-modes.ts`]): `LabelCoverage` (`'none' | 'highs' | 'all'`), `labelCoverageParam` (`0` / `h` / `a`, absent: the plot's default), `LABEL_COVERAGES` (a toggle's order), `labelCoverages(mode)` (grouped bars: `highs`, `all`, `none`; others only `none`), `labelCoverageOptions(mode)` (always all three, those a plot can't draw saying why: `'lines'`, or `'stack'`, whose bars don't stand side by side) and `resolveLabelCoverage`. `PlotMode` has no overlay, so `highs` is offered for `group` only. In `pltly/react`: `labelCoverageToggleOptions(options)` (text only: None / Highs / All, with tips).
2. **`barLabels(series, coverage, opts?)`** (`pltly/plotly`, [`bar-labels.ts`]), standalone rather than inside `seriesTraces`, as crashes builds its own traces. `series` is `{ name, values }[]`. It returns `traces` (per series, to spread into its bar trace: `text`, `textposition: 'outside'`, `textangle`, `constraintext: 'none'`, `cliponaxis: false`, `textfont.size`), `layout` (to spread into the layout) and `room` (px to add to `margin.t`).
   - `highs`: over each x's highest bar (ties: the later series), `highText(format(value), name)` (default `` `${text}<br>${name}` ``), unrotated, at `highSize` (11). `room`: its lines at 1.3em, plus 3px (32 for two lines at 11px; crashes used 30).
   - `all`: every bar's value but zeros, `textangle: -90`, at `allSize` (9), with layout `annotationoverlap: 'hide'`, `bartextpriority: 0`, and `bartextminsize` with `minSize`. (Since [`bar-text-above-shapes.md`](bar-text-above-shapes.md), every coverage's layout also has `bartextlayer: 'above'`.) `all`'s labels also have `textfont.shadow: 'auto'`, a halo in the contrasting color (crashes found it clean at 9px over its mean lines); the `shadow` option changes it, or turns it off with `'none'`, or gives `highs` one. `room`: the widest label, turned, plus 3px. plotly ignores the layout keys and draws every label.
   - `none`: no text, but the traces carry `highs`' placement, so text an app adds (crashes' hovered year, via `activeStyle`) sits as `highs`' would; no `room`.
   - `format` defaults to `fmtNum` (crashes' `String(v)` for counts under 1000).
3. **Shrink before giving way** (SVG backend): `layout.bartextminsize` (px). With `bartextpriority`, a label that overlaps one kept is tried at smaller sizes, in 0.5px steps down to the floor, keeping the point it's anchored at (its bar's end); it gives way only if it still overlaps.

**Changed on the way:** among bar labels of equal priority, the *later* trace's now stays, as plotly draws it over the earlier's. It was the earlier's (contrary to what crashes read in the docs: at 26 years, 2001–2004 kept all their labels). The new order matches crashes' wording and its in-app help ("later years first").

**Not done:** `seriesTraces` doesn't take a coverage. Its grouped `out` already places labels above each bar, fitted in JS (for both backends); `barLabels` can join it when a `seriesTraces` app wants `highs`.

Tests: `plot-modes.test.ts`, `plot-toggles.test.tsx`, `bar-labels.test.ts` (each coverage's exact output), `backend-types.test.ts` (each coverage's traces and layout fit both backends' types and the SVG schema), `scene.test.ts` (tie order; `bartextminsize`: the size a label shrinks to, its anchor), each with negative controls; e2e `svg-bar-coverage.spec.ts` (`highs`: the 12 labels, in order; `all`: no two overlap, the latest year keeps its 12 at 9px, others shrink to no less than 7px), with negative controls. Gallery: `bars-coverage-highs`, `bars-coverage-all`, `bars-coverage-all-26`. Demo: `svg-interact.html?fixture=by-month-highs` / `by-month-all`.

[`plot-modes.ts`]: ../../src/core/plot-modes.ts
[`bar-labels.ts`]: ../../src/plotly/bar-labels.ts
