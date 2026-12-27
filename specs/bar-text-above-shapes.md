# Bar labels drawn over `layer: 'above'` shapes

From the nj-crashes session (branch `svg`, `www/src/njsp/FatalitiesByMonthBarsPlot.tsx`, on dist `e9599f5`).

## Problem

Fatalities by Month draws grouped bars per month, `barLabels(…, 'all')`, and a horizontal mean line over each month's bars: two `type: 'line'` shapes, default `layer: 'above'` (a 4px `rgba(0,0,0,0.5)` underlay, then a 2px `rgba(255,255,255,0.9)` line).

`g.pltly-shapes-above` comes after `g.pltly-marks` in the plot's `<g>`, so a bar label whose bar ends near the mean has digits hidden under the line. In `?s=by-month-bars&y=2019-2026` with labels `all`, Feb '22's "37" reads "7", Apr's "32" reads "2", and Jan's "45" reads "5". The labels' overlap / give-way pass doesn't know about the line either.

Plotly.js does the same thing (its bar text belongs to the trace, under `above` shapes), so the default matches it. But a value label hidden under a reference line is never what the app wants, and the app has no way around it: `layer: 'below'` puts the line under the bars.

## Ask (pltly's call which)

1. **A layer between bars and their labels**: e.g. shape `layer: 'between'` with pltly's meaning (above the marks, below bar text), or a layout flag (`bartextlayer: 'above'`) that draws bar text after `shapes-above`.
2. Or: with `annotationoverlap: 'hide'`, treat `above` line shapes as obstacles, so a label that crosses one shrinks (`bartextminsize`) or moves before it gives way. This is more work and probably less predictable than (1).

(1) seems enough: drawn over the line (with the line's dark underlay behind it), "37" reads fine.

## Done when

- The by-month fixture (`svg-interact.html?fixture=by-month-all`, plus a mean line per x) shows every kept label whole where it crosses a line.
- nj-crashes opts in on Fatalities by Month's mean lines.
