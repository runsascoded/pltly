# Bar labels as wide as their position, not their bar

From the path session (hudcostreets/path), 2026-12-29.

## The ask

When one trace of grouped bars is highlighted (pltly's `activeStyle`), its bars widen a little and show their values above them (`textposition: 'outside'`). Those labels should be able to run wider than their bar, as wide as the bar's position (its x category), so they're legible. Ryan, on path's by-month plots: "in HL mode, the labels can go wider than each bar, to be more legible? (work that into pltly)".

## What happens now

path's by-month plots: 12 months, 14–16 years grouped per month, `bargap` default. The active year gets `width: 0.25` (a quarter of a month) and labels like "328k" / "10.3M" above each bar.

Measured on path's dev server, with 2016 highlighted:

| Plot | Width | Month slot | Label as drawn | Why |
|---|---|---|---|---|
| PATH rides (`textfont.size: 14`, `constraintext` default) | desktop, 1280px | 90px | 22.5px wide, ~9px font | shrunk to the bar (plotly's `constraintext: 'both'`) |
| PATH rides | Pixel 7 | 29.5px | 7.4px wide, ~3px font: unreadable | same |
| B&T traffic (`size: 11`, `constraintext: 'none'`) | Pixel 7 | 29.5px | 30px wide, full size | neighbours touch or overlap ("10.3M10.3M", "8.6M8.7M") |

So neither of plotly's two choices works: `'both'` fits the label to the bar (too small everywhere, illegible on phones), and `'none'` lets neighbours collide once positions are narrow.

## What path wants

1. **An outside label may be as wide as its position, less a small gap**, rather than its bar: full size where that fits (desktop: "328k" at 14px is ~36px in a 90px slot), shrunk to the position where it doesn't (phones: about 27px of a 29.5px slot, ~11px font for "328k"). Labels of one trace sit at the same offset in every position, so position-wide labels can't overlap each other.
2. **One size per trace.** "9.8M" and "10.3M" would shrink by different amounts; the trace's labels should share the smallest scale, as `uniformtext` with `scope: 'trace'` does. If `uniformtext: { mode: 'show', scope: 'trace' }` already composes with (1), that's enough; say so and path sets it.
3. **Stay in the plot**: Jan's and Dec's labels, centred on a bar near the plot's edge, slide inward rather than being clipped (or crossing the y axis).

A pltly-only attribute (plotly ignores it), on the trace since only the active one has labels, e.g. `constraintextto: 'bar' | 'position'` (default `'bar'`, plotly's). Name and placement are yours; a `layout` attr like `bartextpad` would also do if that fits pltly's conventions better.

## Also seen (lower priority, your call)

- **Labels under the means.** With `groupmeans`, a month's mean line can cross the active bar's label when the mean is just above the bar's top (B&T, Jan on a Pixel 7: the line runs through "8.6M"). pltly draws both, so it could lift a label above its position's mean line, or draw the label over the line with a `textfont.shadow: 'auto'` outline.
- **A shared helper?** path and crashes both hand-build the same active style (`width`, `zorder`, `text` as `<b>328k</b>`, `textposition: 'outside'`, `textfont`). If pltly offered it (say, value labels for the active trace with a formatter), both could drop theirs. Only if it falls out naturally.

## Done when

- A demo fixture: grouped bars, 12 positions × 15 traces, one active trace with labels, at phone and desktop widths, showing full-size labels where they fit, uniformly shrunk ones where they don't, none overlapping and none clipped at the ends.
- Tests in the style of the existing bar-text ones (`barText.test.ts`, scene parity where plotly has an equivalent; this one has none, so pltly-only fixtures).
- Tell path the dist SHA. path will set the attribute in its `activeStyle` (PATH and B&T alike, one font size for both) and drop a stale comment there about `constraintext` causing relayout lag, which dates from Plotly.js.
