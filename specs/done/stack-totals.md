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

## Done (2026-12-28)

`layout.stacktotals` (SVG backend; plotly ignores it), close to the proposal. Two departures:
- **`pad` instead of `yshift` / `yanchor`**: pixels between the stack's end and its total's near edge (default 3, as plotly's outside bar labels). It works for horizontal stacks too, where the total goes past the right end. CrashPlot's single-trace case (`yanchor: 'bottom'`, `yshift: 6`) is about `pad: 8` (an annotation's box adds 2px of border and padding); the centered ones (`yshift` 10 or 14) come to about `yshift` less half the text's height.
- **`texttemplate`'s default** is `'%{total}'`, formatted as hover formats the value axis's values (`7`, `5000`), as a bar's `%{value}` is. `%{total:,.0f}` / `%{total:.2s}` format it with d3.

As built:
- **Which stacks**: per group of bars (a pair of axes, one orientation), with `barmode` `'stack'` or `'relative'`; other modes, and a log value axis, are reported as unsupported (strict mode throws). A stack is the drawn bars at a position. Its total sums their values as given (before `barnorm`, so a 100% stack's total is the raw count), and is drawn only if positive. It goes past the stack's far end: the highest of its bars' ends, as laid out.
- **Order for `text`, `font.color` and `priority`**: positions as they first appear over the group's bar traces, `legendonly` ones too, so hiding a trace doesn't shift them; not `visible: false` ones.
- **Autorange**: the value axis leaves room past each stack's end for its total (`pad` plus the text's height, or width for horizontal stacks), as annotations' do, so the tallest's text fits in the plot area.
- **Painted** after the bar labels (`.pltly-stacktotals`, each a `text.pltly-stacktotal`), under the legend and annotations, unclipped. `scene.stackTotals` has each total's stack index `k`, its `total`, its text and its box.
- **Overlap**: with `annotationoverlap: 'hide'`, totals join the annotations' pool at `priority` (default `'interest'`: `interestPriority` over each group's totals, 1 and up), and bar labels too with `bartextpriority`. Without `'hide'`, every total draws.
- **`soletext: 'hide'`** (default): a stack with one nonzero drawn segment drops that bar's label while its total shows. In the overlap pool, the label is weighed right after its total, at the lower of the two priorities: if the total is kept, the label goes without taking room from anything; if the total gives way, the label comes back if it fits. This goes by the stack's segments, not by comparing texts. `'show'` keeps the label.
- **Legend**: the totals come from the drawn traces, so `soloMode: 'hide'` (or an app's `legendonly`) changes them, and the lone-segment rule follows, with no app code. With the default fade, faded traces still count.
- **Pure helpers** (`src/svg/stackTotals.ts`, exported from `pltly/svg`): `barStacks` (a group's stacks: span, total, far end, lone segment) and `stackTotalBox` (where a total's text goes). `keepClear` in `annotations.ts` takes `unless`, the item an overlapping one is weighed after and gives way to.

Tests:
- `stackTotals.test.ts`:
  - totals and lone-segment labels, `soletext: 'show'`, placement, the autorange's room;
  - a hidden trace (sums, order kept), `visible: false`, non-positive totals;
  - `texttemplate`, `text`, `font` by stack, `pad`, `barnorm`, horizontal stacks;
  - overlap: totals by priority (lone labels come back), per-stack priorities, a lone label weighed after its total, totals hiding each other by `interestPriority`;
  - unsupported modes.
  - Negative controls fail it: `unless` ignored (1 test), lone labels never dropped (4), no autorange room (1).
- e2e `svg-stack-totals.spec.ts`, on demo fixture `stack-totals` (a town's deaths by victim type, `soloMode: 'hide'`): totals and label counts; pinning Driver sums it alone, with no labels, and unpinning restores both. With `soletext: 'show'` in the fixture, both tests fail.
- Gallery: `bars-stack-totals`.

Adopting in nj-crashes: drop the totals annotations in `FatalitiesPerYearPlot` and `CrashPlot` for `stacktotals`.
- FatalitiesPerYearPlot: `text` with `"123*"` at the current year, and `font.color` by year for the projected-hover fade.
- CrashPlot: `visible: x ≤ 30 && !pct`, with `texttemplate: '%{total:.2s}'` or `text` from `formatK`.
- Both keep `annotationoverlap: 'hide'` and `bartextpriority: -1`. Their totals' default priority matches today's `interestPriority`.
