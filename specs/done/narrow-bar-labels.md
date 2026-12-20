# Value labels on narrow bars

**Status (2026-12-20): done.** From the hbt session, 2026-12-20. On a phone, `seriesTraces`' labels vanished from most bar charts, so the label toggle's buttons did nothing there (hbt's hourly chart: 24 bars in ~330px). hbt wrapped `seriesTraces` to fix that ([`www/src/lib/label-fit.ts`][label-fit], with tests); pltly now does it itself, and hbt can delete its wrapper.

## What happened before

- **Inside, stacked:** always `textangle: 0`. Once the widest label didn't fit across a bar at 8px, plotly's `uniformtext` hid it (and every one as wide), though most segments were tall enough to hold it rotated.
- **Above, stacked totals:** across, else rotated when a bar was ≥ 13px (`LABEL_FONT + 2`), else no labels at all.
- **Above, grouped:** the same, per bar. Grouped bars on a phone are ~6px, so nothing.
- **`LABEL_CHAR_PX` 6.6 was low.** "2.3M" is 27.3px at 11px, not 26.4, so a 25px bar that the estimate said fits at 8px didn't. Plotly also keeps `TEXTPAD` (3px) on each side inside a bar.
- **Above, grouped, rotated: shrunk to about half size** (found here). Plotly shrinks an outside label by `bar width / label width`, taking its width before it's turned. At 15px per bar, "2.1M" was drawn at 6px, and "2M" at 11.

## What it does

In [`label-fit.ts`] (`insideFit`, `placeAbove`, `labelPx`; internal) and [`series-traces.ts`]:

1. **Inside labels turn 90° when they don't fit across.** Across if the widest label at `minsize` (8px) plus `2 × TEXTPAD` fits the bar; else along (`textangle: -90`) if a line at 8px plus `2 × TEXTPAD` does (bars ≥ ~16px); else none. The same rule for stacked and grouped bars.
2. **Labels above, when even rotated won't fit: as many as fit, tallest first.** Each bar's label (or stack's total), in order of height, if its box stays in the plot (± half a slot) and clears every other bar and every label already placed. Peaks get theirs; bars beside a taller one don't.
3. **Rotated labels above grouped bars are full size** (`constraintext: 'none'`).
4. **It says what it drew.** `labels` is the mode drawn: the one asked for, or when none of those fit, the plot's next option that does (`labelModes(…)`). `unfit` lists the options that can't show anything at this width, whichever was asked for. Before the plot is measured, or with nothing to label, nothing is unfit. Lines give `labels: 'off'`.
5. **Widths per character**, as measured, in place of `LABEL_CHAR_PX`.

### What differs from hbt's wrapper

- **Grouped labels stay on their bars** (per-point `text`, `''` where one doesn't fit), instead of becoming annotations with an `xshift`. Annotations would stay behind when a legend click hides or fades their series, at the offsets of the old groups.
- **`unfit` can include `'out'`**, when every label above would leave the plot.
- **`labels` is `'off'` for lines**, where hbt's returned what was asked for.
- **The measured widths are Verdana's**, not Open Sans's. Plotly asks for Open Sans, then Verdana; Chrome on a Mac without Open Sans measures both the same, and an `"Open Sans"` family alone falls through to a serif. Verdana is the wider, so labels that fit in it fit in either.
- **Each label is compared only with the bars and labels in its reach**, not with all of them. It now runs whichever labels are asked for, to fill `unfit`.

### SVG backend

It drew "-" for a bar whose `text` is `''` under `texttemplate: '%{text}'`, which is how the labels that don't fit are left out. Plotly uses a `text` array's elements as they are, and "-" only for elements past its end, or a single `text: ''`. Fixed in [`barText.ts`].

## Not done

- **`LabelToggle`'s `unfit`** waits, with the other toggles, for the shared `Seg` ([`plot-kit.md`](../plot-kit.md)). The demo disables its own buttons.
- **Stacks' totals float when a legend click hides other series**: they're annotations, so they keep the full stacks' heights. It was so before, but narrow plots now fall back to totals more often. Totals as a text trace would be hidden with the rest, once the SVG backend draws scatter `text` (which hbt and path need too).
- **Soloing a grouped series** shows only the labels that fit among all the series, though its bars then widen.

## Tests

[`label-fit.test.ts`], [`series-traces.test.ts`]; 5 scene-parity fixtures (`seriesTraces: …narrow`, `bar text from a template, empty texts`); and in [`plot-kit.spec.ts`], on both backends, that no label drawn overlaps another label or another bar. Demo: `demo/plot-kit.html`, with its width control (`?x=hours&t=i&w=390`, `?m=g&t=o&w=500`).

[label-fit]: https://github.com/hudcostreets/hbt/blob/main/www/src/lib/label-fit.ts
[`label-fit.ts`]: ../../src/plotly/label-fit.ts
[`series-traces.ts`]: ../../src/plotly/series-traces.ts
[`barText.ts`]: ../../src/svg/barText.ts
[`label-fit.test.ts`]: ../../src/plotly/label-fit.test.ts
[`series-traces.test.ts`]: ../../src/plotly/series-traces.test.ts
[`plot-kit.spec.ts`]: ../../e2e/plot-kit.spec.ts
