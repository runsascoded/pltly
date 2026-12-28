# `uniformtext.scope`: uniform label sizes per trace, not per plot

From nj-crashes (the NJ DOT chart, `www/src/njdot/CrashPlot.tsx`).

## Problem

`layout.uniformtext: { mode: 'hide', minsize: 7 }` does two things at once:

1. every bar label takes the size of the label that shrinks most to fit its bar, across the **whole plot**;
2. labels that would fall below `minsize` are hidden.

In a stacked chart whose series have labels of different lengths, (1) shrinks every series to the tightest one. In the NJ DOT chart stacked by severity, Injury's labels ("82k", 3 characters, in tall segments) shrink to the size of Other's ("230k", 4 characters, limited by bar width). The user noticed Injury's labels looked a size smaller than they need to be.

`mode: false` gives each label its own size, but then nothing hides labels in thin segments: stacked by county (21 series), dozens of labels render 0–6px tall. `bartextminsize` doesn't cover this; it only shrinks labels that overlap other labels.

So today there's no way to say "size each series on its own, and still hide labels that would be too small to read".

## Ask

`layout.uniformtext.scope?: 'plot' | 'trace' | 'label'`, default `'plot'` (today's behavior, plotly's):

- `'trace'`: labels share the size of the tightest label **in their trace**. Labels that would fall below `minsize` are hidden (`mode: 'hide'`) or drawn past their bars (`'show'`), as now, and don't count toward their trace's size.
- `'label'`: each label takes the largest size that fits its bar (up to `textfont.size`), and labels below `minsize` hide or show per `mode`. This is `mode: false` plus the minimum.

nj-crashes would use `'trace'`: series stay internally consistent, and series differ from each other.

Plotly ignores the attribute, so a plotly-backend chart falls back to plot-wide uniform sizes.

## Acceptance

- In a 3-trace stack where trace A's labels fit at 12px and trace B's at 10px, `scope: 'trace'` draws A's at 12 and B's at 10; `'plot'` draws both at 10.
- In a 21-trace stack with many thin segments, `scope: 'trace', mode: 'hide', minsize: 7` draws no label under 7px.
- `'label'`: two labels of one trace in bars of different widths get different sizes, and none is under `minsize`.

## Consumer

nj-crashes, `CrashPlot.tsx`: today it sets `uniformtext` only when not stacking by severity (by severity every labelled segment is tall, so `mode: false` is safe there). With `scope: 'trace'` it would set `uniformtext: { mode: 'hide', minsize: 7, scope: 'trace' }` for every stack and drop the special case.
