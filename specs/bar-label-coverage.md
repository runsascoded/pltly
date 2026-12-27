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
