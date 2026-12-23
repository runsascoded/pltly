# Legend items: narrower symbols, a set symbol–text gap, rows that fill, custom items (from crashes)

From Ryan's phone review of crashes' SVG charts (Pixel 7, 412px CSS; also 360px).

## Context

crashes' year legends have 25–26 entries ('01–'26), 27 from January:
- Last 12 Months / YTD Deaths (`YtdDeathsPlot`): line symbols, bottom legend on phones.
- Fatalities by Month (`FatalitiesByMonthBarsPlot`): bar symbols (squares), bottom legend on phones.

Today a horizontal legend at 412px fits 5 line entries per row, or 6 bar entries: 5 rows. Each entry is ~63px: 5px, the 30px symbol slot, a gap, the text ("'02", ~20px at 12px), the item gap. Bar squares are ~12px, centered in the 30px slot, so their text starts ~13px after the square. Ryan:
- "If we narrow the color swatch LI lines, could we fit 6 or even 7 across?"
- "pltly should allow such/arbitrary customization of LIs (including passing a custom renderer component)."
- "I can even imagine 26 as 2 rows of 7 and 2 of 6, in 'all'-justification (expand to fill line)."
- "distance bw LI swatch and label is too large, pltly should let that config'able too."

## Asks

1. **`legend.itemwidth`**: plotly's symbol-slot width (default 30; plotly's minimum is 30). Honor it, allowing less (say down to 8) as pltly's extension. Lines and fills span the slot; marker and bar squares are centered in it.
2. **A symbol–text gap**, e.g. pltly-only `legend.itemtextgap`. Default: plotly's text position (`itemwidth + 2 * itemGap`). For bar and marker squares, measure the gap from the drawn square, so a square sits as close to its text as a line does.
3. **Rows that fill**, for horizontal legends:
   - Balanced rows: with at most 7 per row, 26 entries make rows of 7, 7, 6, 6, not 7, 7, 7, 5.
   - Each row's entries spread across the legend's width ("all"-justified), at least where entries have room to spare.
   - Option names are your call (e.g. `legend.entrywidthmode: 'fill'`, or `legend.rows: 'balanced'` + `legend.justify: 'fill'`).
   - A bottom legend can use the figure's whole width (plotly's `legend.xref: 'container'`), not only the plot area, which leaves out the y-axis tick margin.
4. **Custom items**: a React prop on the SVG plot (e.g. `renderLegendItem`) receiving each entry's name, trace index, color(s), symbol kind (line / bar / marker / fill), dash, and state (hovered / pinned / dimmed). It returns SVG content of a declared width and height. pltly keeps the hover, pin and drag behavior.

## Target in crashes

- 412px: 7 year entries per row (25 entries: rows of 7, 6, 6, 6); 360px: 6 per row.
- Line symbols ~14px long with a ~4px gap to the text, and squares ~10px with the same gap.
- crashes will set `itemwidth`, the gap and the fill options on its year legends, on phones at least.

## Implementation (pltly)

### Part 1: `itemwidth`, `itemtextgap` (done)

- **`legend.itemwidth`** follows plotly: lines and fills span the slot (5px in), marker and bar squares are centered in it, and text starts 10px past it. Plotly's minimum is 30; pltly accepts down to 8. Below 12px the bar square shrinks to the slot, and below 16px the marker bound does too. Scene-parity configs "legend itemwidth (wide slots)" and "legend itemwidth, horizontal" (`itemwidth` 50 and 44) match plotly.
- **`legend.itemtextgap`** (pltly-only) is the px from each entry's symbol *as drawn* to its text: a line's end, a square's or marker's right edge (outline included). In a horizontal legend each entry has its own text position. In a vertical or grouped legend the texts line up at the farthest one, so mixed lines and squares stay aligned. Unset, the text sits where plotly puts it.
- Interaction fixtures `narrow-legend-lines` (`itemwidth: 14`) and `narrow-legend-bars` (`itemwidth: 10`), both with `itemtextgap: 4` at 412px, fit 7 and 8 entries per row. Unit tests in `legend.test.ts` cover the geometry.

### Part 2: balanced, filled rows; `xref: 'container'` (done)

- **`legend.xref` / `yref: 'container'`** follow plotly. `x` / `y` are fractions of the figure, and the legend reserves one side of the margins (plotly's `expandMargin` + `doAutoMargin`'s `reservedMargin`) instead of pushing. Scene-parity configs "legend container-referenced, at the bottom" / "…, vertical, right" and "legend paper x, container y" match stock and the fork.
  - As in plotly, the reserved side treats the requested margin as free unless another push claims it. A bottom legend therefore overlaps the x tick labels unless the x axis has `automargin: true`.
  - Plotly's container x with paper y below the plot is unstable: each redraw reserves more. Don't use that combination.
- **`legend.rows`** (pltly-only, horizontal legends without groups):
  - `'balanced'` keeps plotly's count per row (its fixed `maxItemWidth + itemGap` columns) and spreads the entries evenly over that many rows, larger rows first. At 412px, 25 years go 7, 6, 6, 6 where plotly gives 8, 8, 8, 1.
  - `'fill'` also justifies each row: its first entry at the legend's left, its last `itemGap` short of the right. Hit areas run to the next entry.
  - With `xref: 'container'` the rows may use the figure's width from the anchor (centered: all of it) rather than the plot's.
- Fixtures `narrow-legend-balanced` and `narrow-legend-fill` (container-referenced at the bottom, x `automargin`) show both. Unit tests: `legend.test.ts` "`rows` (pltly)".

### Part 3: custom items, `legendItem` (done)

`<SvgPlot legendItem={{ size, render }}>` (also `SvgBackend`'s `legendItem`; types `LegendItemRenderer`, `LegendEntry`, `LegendItemState` from `pltly/svg`):
- **`size(entry) → { width, height }`** declares each item's box. Layout (`layoutScene`'s `legendItemSize`, so it stays pure) uses it in place of plotly's symbol and text: rows, columns, `rows: 'balanced' | 'fill'`, the margins, and hit areas all follow. Items keep plotly's 5px `itemGap` between them; the box gets no other padding.
- **`render(entry, state)`** draws in the box, `(0, 0)` its top-left.
  - `entry`: `trace`, `name`, `legendgroup`, `kinds` (`'fill' | 'line' | 'bar' | 'marker' | 'text'`, what plotly's symbol would show), `color` (the main one), `colors` (per kind), `dash`, `opacity` (the trace's, so faded under the default fade), `hidden` (`'legendonly'`).
  - `state`: `hovered`, `pinned`, `active` (pinned, else hovered, else another plot's), `dimmed` (another trace is active).
- pltly keeps each item's hover, click / pin and drag. Drag now reads names from `data-name` on SVG items, so a custom item can show any text.
- `figureOf` records `legendItem`, so `toImage(figureOf(el))` exports the custom items. `sceneToSvg(scene, { legendItem })` draws them in their idle state.
- Demo: `demo/src/legend-chips.tsx` (rounded chips in each trace's color). It's used by the `custom-legend-items` interaction fixture and the main page's "Drag-reorderable custom legend items" card.
- Tests:
  - `legend.test.ts`: boxes laid out horizontally and vertically, and `legendEntry` per trace kind.
  - `static.test.ts`: `sceneToSvg` with and without `render`.
  - `svg-interaction-parity.spec.ts`: the plot fades exactly as with the default items, and each chip's state per step.
  - `legend-drag-click.spec.ts`: click pins, drag reorders.

The name `renderLegendItem` became `legendItem`, holding both functions, since layout needs the size before anything renders.
