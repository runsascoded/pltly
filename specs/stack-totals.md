# `layout.stacktotals`: each stack's total above it; a lone segment's label goes

From nj-crashes (branch `svg`). SVG backend only; plotly ignores the key, like `groupmeans`.

## Problem

nj-crashes' two stacked-bar charts each draw their stacks' totals as annotations they compute themselves (`www/src/njsp/FatalitiesPerYearPlot.tsx` ~L706–745, `www/src/njdot/CrashPlot.tsx` ~L821–866): sum the visible traces per x, format, `interestPriority` for `priority`, `yshift` above the bar, `annotationoverlap: 'hide'`.

Because the totals are opaque annotations, pltly can't know that a stack with one nonzero segment shows the same number twice: inside the segment, and as the total above. On a town page (Wanaque: one death a year, mostly) every bar reads "1" inside and "1" above. The inner label should go when it's the stack's only segment and the total shows.

## Proposal

```ts
layout.stacktotals?: {
  visible?: boolean                    // default true when the object is present
  texttemplate?: string                // d3-format over `%{total}`; default '%{total}' with pltly's number format
  text?: (string | null)[]             // per-x override of the formatted text, aligned to the stacks' x order (see below); null: use texttemplate
  font?: { size?: number, color?: string | (string | null)[], family?: string }  // color may be per x
  yshift?: number                      // px above the stack's top; default ~ TEXTPAD
  yanchor?: 'bottom' | 'middle'        // default 'bottom'
  priority?: 'interest' | number[]     // default 'interest' (`interestPriority` over the totals); joins the annotations' overlap pool
  soletext?: 'hide' | 'show'           // default 'hide': see below
}
```

- **Which stacks:** bar traces with `barmode: 'stack'`, per x (and per `xaxis`/`yaxis` pair, if more than one). Sum only visible traces (`visible: 'legendonly'` and `false` don't count), so legend toggles and hover-solo update the totals with no app code. A total of 0 draws nothing. `relative` mode with negatives: out of scope (draw over the positive stack only, or skip; your call, documented).
- **x order for per-x arrays (`text`, `font.color`):** the order the stacks' x values first appear across the traces, which is what the apps already use. A `Record<x, string>` would be clearer if you prefer; either works for us.
- **Overlap:** totals join the same pool as annotations under `layout.annotationoverlap: 'hide'`, with `priority` comparable to annotations' (nj-crashes: totals `interestPriority` 1…n, fatal tags `-0.5`, bar text `bartextpriority: -1`).
- **`soletext: 'hide'`:** where a stack has exactly one nonzero visible segment and its total is drawn, that segment's inner label (`texttemplate`/`text`) is not drawn: the total above says it. If the total gives way in an overlap, the inner label comes back. This is by value (the segment *is* the total), not by comparing strings, so it holds when the two use different formats.
- A single visible trace (filtered or solo'd down to one) is the same rule: every segment is its stack's only one, so labels go above as totals. CrashPlot does this by hand today (`isSingleTrace`: `yanchor: 'bottom'`, bigger font); it would pass a different `font.size` when one trace is visible.

## What nj-crashes needs from it

- FatalitiesPerYearPlot: total over the enabled victim types plus the current year's projected remainder (a hatched stacked trace), shown as `"123*"` when there's a projected part (`text` override for that x); while "Projected" is hovered, every other year's total fades (`font.color` per x). Totals only when no type is solo'd.
- CrashPlot: totals only when ≤30 x values and not 100%-stacked (`visible`), `formatK` text (`texttemplate` with an SI format, or `text`).

## Acceptance

- A stack with one nonzero segment: total above, no inner label. Two or more: both, as now.
- Hiding a trace via the legend updates the totals and the sole-segment rule with no new layout from the app.
- Totals and annotations hide each other by `priority` under `annotationoverlap: 'hide'`; a total that gives way brings its lone segment's label back.
- Gallery example: a stack with a few lone-segment x's.
