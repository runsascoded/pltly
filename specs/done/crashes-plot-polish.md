# Plot polish from the crashes review (2026-12-27)

From Ryan's review of crashes.hccs.dev's charts, which have all moved to pltly's SVG backend (crashes branch `svg`, reviewed at `http://m3:4017`). Each section stands alone; order is by how visible the problem is.

## 1. Legend items mustn't move when one is hovered or pinned

**Repro:** crashes "Reported Crashes" chart, Stack By → Make (12 items in a centered, horizontal legend). Hovering "Ford" shifts every item ~5 px left; hovering "Chevrolet" shifts them again.

**Cause:** `react/Plot.tsx` sets the active item's `fontWeight` (default 600, `PlotlyProvider` / plot props), but the legend's layout (`legend.ts` → `computeLegendDimensions`) measures every item at its normal weight. The bold item is wider, the row is re-centered, and everything after it (or the whole row, when centered) moves.

**Want:** item positions independent of which item is active. Measure each item at the widest weight it can be drawn in (the active weight, if one is configured), so the row's width and every item's x stay put. The `fontWeight` per-trace option in `LegendLayer` (consumers bolding a pinned trace) needs the same: measure at the widest weight it can return, or take a `maxFontWeight` hint.

**Test:** a legend's item boxes are equal before and after hovering any item, for horizontal centered, horizontal left and vertical legends.

**Resolved (2026-12-27): not the bold.** crashes passes `boldWeight="normal"` (no item was bold), and pltly's legend layout doesn't depend on weight: the scene places the items, and the bold is applied only when drawing. What moved, measured on crashes' dev server (Stack By → Make, hover Ford): hovering an item makes crashes solo it (`visible: 'legendonly'` on the others), so y's tick labels get shorter, `yaxis.automargin` shrinks the left margin (the plot area moved 7 px, x 273 → 266), and the legend, centered on the plot area (`x: 0.5`), moved half that. plotly does the same.

- **Fix, in crashes:** `layout.margin.l` is the floor automargin grows from, as in plotly. Set it to fit the widest y labels, and soloing no longer moves the plot area or the legend.
- **Tests:** [`scene.test.ts`] (automargin grows past `margin.l`, never below it), and [`SvgPlot.test.tsx`] (a pinned, bold item moves no item's hit box or text, for horizontal centered, horizontal left and vertical legends). Negative control: offsetting the bold item's text fails all three.
- Bold text is a little wider than its measured width, so it runs a few px into the gap after it. Nothing moves, so measuring at the bold weight (which would widen every legend past plotly's) isn't worth it.

[`scene.test.ts`]: ../src/svg/scene.test.ts
[`SvgPlot.test.tsx`]: ../src/svg/SvgPlot.test.tsx

## 2. Pinned legend items look pinned, by default

Ryan: "can pltly offer a way to distinguish pinned LI in UI? and default UI for it?"

Today a pinned item and a hovered one look the same (bold). Clicking an item pins it (`LegendItemState.pinned`), so a pinned item should say so on its own, with no consumer code: e.g. an outline or tinted pill behind the item, or an underline, plus the bold. Hover keeps today's look. A consumer can turn it off or restyle it (a `legend` option or CSS class on the item: `pltly-legend-item--pinned`).

crashes' NJ DOT chart pins a severity (Fatal / Injury / Other) to show it alone. With the default style, a screenshot shows which one is pinned.

**Done (2026-12-27), SVG backend:** a pinned item gets a rounded box behind it (its hit area, `.pltly-legend-pin`, tinted with the legend's text color, so it suits light and dark themes), on top of the bold, and its `<g>` gets `pltly-legend-item--pinned`. Hover looks as it did. `legendPinStyle: 'none'` (on `<SvgPlot>`, `<SvgBackend>` and `<Plot>`) drops the box and keeps the class; CSS restyles `.pltly-legend-pin`. Custom items (`legendItem`) draw their own, from their state's `pinned`. The plotly backend is unchanged. Note crashes passes `boldWeight="normal"`, which §1 showed isn't needed: the bold never moved anything. Tests: `SvgPlot.test.tsx` (the box over the pinned item's hit area; `'none'`; nothing pinned) and e2e `svg-legend-pin.spec.ts` (click pins, hovering another leaves the box on the pinned one, a click elsewhere unpins), each with a negative control (no box drawn).

## 3. `textangle: 'auto'`: rotate counter-clockwise when asked

`barText.ts#placeInside` turns a label that doesn't fit across its bar to `angle = 90`: clockwise, reading top to bottom, which matches plotly. Ryan prefers counter-clockwise (reading bottom to top), which is also the more common convention: y-axis titles, rotated tick labels and Excel's "rotate text up" all read upward.

**Want:** a pltly-only layout key, e.g. `layout.barautoangle: 90 | -90` (default `90`, plotly's), used wherever `'auto'` picks a rotation (inside, and outside if it ever rotates). Explicit numeric `textangle` stays as is. An explicit `-90` already reads upward, but it turns every label, including the ones that fit horizontally.

**Done (2026-12-27):** `layout.barautoangle: 90 | -90` (default `90`). With `-90`, an inside label `'auto'` turns reads bottom to top, in the same place; labels that fit across, and explicit `textangle`s, are unchanged. (`'auto'` never turns an outside label, here or in plotly.) Strict mode takes only `90` and `-90`. Tests: `barText.test.ts` (placement) and `scene.test.ts` (the layout key reaches the labels; `45` is rejected), with a negative control (the scene not passing it on).

## 4. `tickmode: 'sync'`, with round numbers on both axes

crashes' "Car Crash Deaths" chart has a population line on `yaxis2` (`overlaying: 'y'`, `side: 'right'`, `rangemode: 'tozero'`). Ryan: "doesn't pltly have code for harmonizing some nice round-# ticks on y1 and y2 axes?" Today y2 gets its own ticks, which don't line up with y's gridlines.

**Want:**
- plotly's `tickmode: 'sync'` (plotly.js ≥ 2.13: an overlaying axis puts its ticks at the main axis's tick positions). `schema.ts` only allows `'auto' | 'linear' | 'array'` now.
- Beyond plotly, so the synced labels are round: with `tickmode: 'sync'` and an auto range, stretch the overlaying axis's range until the shared positions land on round values. With `rangemode: 'tozero'`, keep 0 at y's 0 and pick y2's step from 1/2/2.5/5 × 10ⁿ, so that n_ticks × step ≥ the data max. Plotly leaves the labels un-round; this can be opt-in, e.g. `tickmode: 'sync'` plus `syncround: true`, if parity matters.

**Done (2026-12-27), SVG backend:**
- `yaxis2.tickmode: 'sync'`, as plotly draws it: y2's ticks at y's, labeled with y2's values there (through the pixel, to 0.01px, as plotly does), no y2 grid; `dtick` / `tick0` ignored; on an axis that overlays none, `'auto'`. A scene-parity case (the population line) matches plotly exactly, and `svg-interact.html`'s `dual-axis-sync` draws it on both backends.
- `yaxis2.syncround: true` (opt-in, since plotly's labels aren't round): an autoranged linear y2's range stretches until the values at y's ticks are multiples of the smallest step of 1, 2, 2.5 or 5 × 10ⁿ that fits its data. The zeros line up whenever both axes show one (not only with `rangemode: 'tozero'`), provided y's zero is one of its ticks; otherwise the data sits as near the middle as the steps allow. Fitting ignores autorange's 5% padding (data and markers still fit), which would otherwise double the step whenever the data reaches just past a gridline. A fixed y2 range keeps plain sync. On crashes' chart: `yaxis2: { overlaying: 'y', side: 'right', rangemode: 'tozero', tickmode: 'sync', syncround: true }`.
- Tests: `syncRoundRange` in `ticks.test.ts`, the scene's labels / positions / ranges in `scene.test.ts` (with negative controls: no sync, no stretch), the gallery's three y2 charts (`src/gallery/svg/axes-y2-*.svg`), and the e2e scene and interaction parity of the sync cases. The plotly backend draws `tickmode: 'sync'` itself and ignores `syncround`.

## 5. One trace, two styles: switch color or dash partway along x

crashes' "Last 12 Months" chart draws one line per year. In its 12-month view, a "year" runs from Dec 28 of the year before to Dec 27, and Ryan wants to try switching the line's color at Jan 1, where the calendar year changes, with a dotted Jan 1 marker.

Plotly can only do this by splitting the line into two traces (`legendgroup`, `showlegend: false` on one), and then hover shows two rows at the seam, and legend hover and pin only light up half.

**Want:** a pltly-only `line.segments` (or similar): `[{ x: <break>, color?, dash?, width? }, …]`, each applying from its `x` onward, with the trace still a single trace for hover, legend and pins. Shapes for the dotted marker already exist (`layout.shapes`).

**Done (2026-12-27), SVG backend:** `scatter.line.segments: [{ x, color?, dash?, width? }]` (type `LineSegment`). Each segment restyles the line from its `x` on, in data order (so leftward along a reversed axis; the input's order doesn't matter). What a segment leaves unset is the line's own style, not the previous segment's. The line is cut at a point on it at each `x`, so the seam is continuous; each style's part is a run in `ScatterMark.line.runs`. Markers that take the line's color (no `marker.color`) take the segment's, and so do hover labels and unified-hover swatches; the legend shows the line's own style. It's still one trace, for hover (one row either side of the seam), the legend and pins. Not with `stackgroup` (reported), and not on `scattergl`; the plotly backend ignores `segments` and draws the line's own style.
- For the 12-month view, to have the legend show the year's own color: set `line.color` to it, then `segments: [{ x: <window start>, color: <year before's> }, { x: '<Jan 1>', color: <its own> }]`, plus the dotted Jan 1 `layout.shapes` line. The gallery's `lines-segments` chart, and the demo's `line-segments` fixture, do exactly this.
- Tests: `scene.test.ts` (runs, seams, unset styles, a point at a break, reversed axis, gaps, a date axis, markers / hover / legend colors, what's reported), each with negative controls (axis direction ignored; hover colors not per point), and e2e `svg-line-segments.spec.ts` (one unified row either side of Jan 1, in that side's color; a legend pin lights the whole line), with a negative control.

## 6. Optional: a "bar labels: none / some / all" control in the plot kit

Ryan asked for toggleable text labels on bar charts, and that this be something pltly provides for such plots in general.

pltly already has the pieces: `textposition: 'none'` (none), `uniformtext: { mode: 'hide', minsize }` (some: only labels that fit at `minsize`), and shrink-to-fit (all). crashes will build the toggle itself first. If the plot kit (`specs/plot-kit.md`) has a home for per-plot toggles, a stock "Labels" control mapping to those three settings would save each consumer writing it.

**Not done, by design (2026-12-27):** the plot kit already has a labels toggle for plots built with `seriesTraces`: `labelOptions` (`pltly/core`) and `labelToggleOptions` (`pltly/react`), with off (none), in (inside each bar where it fits at ≥ 8px, else hidden, via `uniformtext: { mode: 'hide' }`: this section's "some") and out (above each bar, or each stack's total). A stock none / some / all for any bar figure waits on crashes' own toggle, as this section says; when that settles, a spec with what it ended up needing (e.g. "all", shrink-to-fit with no hiding, which the kit lacks) is the next step.

## Not needed from pltly

- **Stacked panels** (population in its own band above the bars): `layout.yaxis*.domain` works already (`scene.ts`). crashes will try a non-overlaying `yaxis2` with `domain: [0.78, 1]` and come back if it breaks.
- **Larger labels inside wide bars:** shrink-to-fit exists, so crashes will raise its `textfont.size` and let pltly shrink labels where they don't fit.
