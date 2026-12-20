# Value labels on narrow bars

From the hbt session, 2026-12-20. On a phone, `seriesTraces`' labels vanish from most bar charts, so the label toggle's buttons do nothing there (hbt's hourly chart: 24 bars in ~330px). hbt now wraps `seriesTraces` to fix that ([`www/src/lib/label-fit.ts`][label-fit], with tests); this spec is for pltly to absorb it, after which hbt deletes its wrapper.

## What happens now

- **Inside, stacked:** always `textangle: 0`. Once the widest label doesn't fit across a bar at 8px, plotly's `uniformtext` hides every one, though most segments are tall enough to hold it rotated.
- **Above, stacked totals:** across, else rotated when a bar is ≥ 13px (`LABEL_FONT + 2`), else no labels at all.
- **Above, grouped:** the same, per bar. Grouped bars on a phone are ~6px, so nothing.
- **`LABEL_CHAR_PX` 6.6 is low.** Plotly's Open Sans at 11px, measured in Chrome: digits 7px, `.` 4, `k` 6.5, `M` 9.3, `%` 11.8; a line is 13.5px tall. "2.3M" is 27.3px, not 26.4, so a 25px bar that the estimate says fits at 8px doesn't, and plotly hides them all. Plotly also keeps `TEXTPAD` (3px) on each side inside a bar.

## Proposed

1. **Inside labels turn 90° when they don't fit across.** Across if the widest label at `minsize` (8px) plus `2 × TEXTPAD` fits the bar; else along (`textangle: -90`) if a line at 8px plus `2 × TEXTPAD` does (bars ≥ ~16px); else none.
2. **Labels above, when even rotated won't fit: as many as fit, tallest first.** Each bar's label (or stack's total), in order of height, if its box stays in the plot (± half a slot) and clears every other bar and every label already placed. Peaks get theirs; bars beside a taller one don't. Placed as annotations (grouped: `xshift` to the bar's offset in its group). Rotated-all, where it fits, stays as is.
3. **Say what couldn't fit.** Return the label mode actually drawn and the options that can't show anything at this width (`unfit`), so a toggle can disable those buttons. A requested `in` that can't fit falls back to the plot's next option (`labelModes(…)`, minus `in`). A disabled button keeps its tooltip, saying why ("the bars are too narrow here"); `LabelToggle` takes `unfit`.
4. Width per character as measured (above), in place of `LABEL_CHAR_PX`.

hbt's `placeAbove(bars, widths, { h, pad, xMin, xMax })` and `insideFit(texts, barPx)` are pure and tested on their own; `fittedSeriesTraces` is the wrapper.

## Done when

`seriesTraces` does the above, the demo's width control shows it, and hbt can call it directly. Tell hbt (a spec in its `specs/`).

[label-fit]: https://github.com/hudcostreets/hbt/blob/main/www/src/lib/label-fit.ts
