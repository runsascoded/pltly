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

## Done

- **`trace.constraintextto: 'bar' | 'position'`** (pltly's; plotly ignores it). `constraintext` still says whether an outside label is constrained (`'both'`, the default, or `'outside'`); this says to what: its bar's thickness (`'bar'`, plotly's) or its position's (`'position'`).
  - A position's width is the trace's position spacing (`bardelta`) in pixels, less a 3px gap. One trace's labels sit one spacing apart, so labels that fit it can't overlap.
  - The fit is by the label as turned (`textangle`), across the position axis; a position is never narrower than its bar.
  - Inside labels fit their bars as ever.
  - So B&T should drop `constraintext: 'none'` (which constrains nothing) and set `constraintextto: 'position'`, as PATH does.
- **One size per trace:** `uniformtext: { mode: 'show', scope: 'trace' }` composes with it (tested): each label fits its position, then the trace's take the smallest size any needed.
- **The plot's ends:** if a label runs past an end, the trace's labels all shift in together (`keptWithin`), so they keep one offset from their bars and from each other, and one size. The shift is at most the active bar's offset from its position's middle (9px on a phone with 2025 active, 1.5px with 2016). A trace's labels span at most n positions less a gap, so a shift that works exists whenever the positions fill the plot.
  - Moving only the end label, as far as its neighbor allowed and shrinking the rest of the way, was the first try. On a phone with the last year active, Dec's label came out at 5.4px against the others' 8.4.
  - What a shift can't fix (a zoomed-in range, both ends full) falls back to that per-label rule. Labels whose bars are off the plot stay put, clipped with them.
  - It runs after `uniformtext`, so a label shrunk by the fallback doesn't shrink its trace's others.
- **Labels under the means:** a `groupmeans` line no longer runs through an outside label. The label lifts, away from its bar, until it's 1px clear of the line's underlay (`clearOfLines`, for any outside bar label under `groupmeans`, flat or trailing). `textfont.shadow: 'auto'` and `bartextlayer: 'above'` aren't needed for it. The gallery's two coverage figures over means changed accordingly: labels that were crossed now sit over the line, and a few crowded labels that gave way now show.
- **A shared active-labels helper:** not done. The parts path and crashes vary (format, color by theme, size) are most of the style, and `uniformtext` is a layout key a trace style can't set, so a helper would only move a few lines.
- **Tops:** an outside label over the tallest bars is clipped at the plot's top unless the trace sets `cliponaxis: false` (and the layout leaves a top margin), as B&T does. PATH's comment about `cliponaxis` causing relayout lag dates from Plotly.js; on the SVG backend it's a plain attribute.
- Gallery: `bars-position-room` (560px, full size), `-phone` (340px, shrunk alike), `-bar` (plotly's, at 340px) and `-end` (2025, shifted in).
- Demo: `?fixture=bar-labels-position&backend=svg`: 12 months × 15 years, 2016 active; "next" cycles plotly's `'bar'`, 2025 active (the shift), and 2016 with `groupmeans` (the lift).
- Tests:
  - unit (`barText.test.ts`): the fit (vs. `'bar'`, gated by `constraintext`, turned, horizontal, never under the bar), `keptWithin` (shift together, the fallback, off-plot labels, horizontal), `uniformtext` composing, `clearOfLines` (clearance, multiple lines, slanted, negative bars, inside labels, horizontal);
  - scene (`scene.test.ts`): path's by-month figure on a phone (vs. plotly's `'bar'`), the first and last years, a desktop, and the `groupmeans` lift;
  - e2e (`e2e/bar-labels-position.spec.ts`, 5): desktop full size, `'bar'`, phone shrunk alike with no overlaps, 2025's shift, `groupmeans`.
