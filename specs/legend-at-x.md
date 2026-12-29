# Legend items at their x (`legend.placement: 'x'`)

## Context

crashes' /days heatmap has a row per year, and a column per day (about 366 columns, ~3 CSS px each on desktop) or per week (53). It marks moving days (DST switches, holidays) on each row, using shapes with legend items (`shapes[].showlegend`). Each day's legend item should stand above that day's columns, not in a row at the top left. The days move a few columns from row to row, so crashes passes the median column.

Items crowd: Halloween (Oct 31) and "DST ends" (~Nov 3) are 3 columns (~10px) apart, and Thanksgiving is a few weeks later. The x changes when the rows are lined up on another day, so it's data the app passes on each render.

Everything the row legend has must keep working: swatch / label targets (`legend.swatch` / `label`), tips (`legendTip`), toggling and hollow-when-hidden, the keyboard, and `onLegendItem`.

SVG backend only: plotly's legend has nothing to extend, and /days is on the SVG backend.

## API

- **`layout.legend.placement: 'x'`** (pltly's; default: plotly's box). The legend becomes a strip directly above the plot area, its height pushing the top margin.
- **`legendx`** on traces and shapes: the item's x, in its x axis's data units (dates, categories and numbers convert as the axis converts the trace's own `x`). A trace uses its `xaxis`. A shape uses its `xref`, where `'paper'` is a fraction of the plot's width.
- An item with an x stands over it, joined to the plot's top edge by a thin line (its *pole*) in the item's color. The pole rises to the item's symbol, whose left end it meets, so a line swatch reads as a flag: `┌── Halloween`.
- Some items go in the strip without a pole: those with no `legendx`, or one off the x axis's range (zoomed away), and "Hide all" / "Show all". They're packed from the side `legend.x` / `xanchor` give (left by default), wherever they fit.
- `legend.y`, `yanchor`, `orientation`, `maxheight` and groups' gaps don't apply. `bgcolor`, `bordercolor` and `borderwidth` draw a box around the strip.

## Layout

- Tiers stack up from the plot, tier 0 nearest it.
- **No pole crosses an item.** Items are placed right to left (by x, descending), each in the lowest tier where:
  - it doesn't overlap another item (with a gap);
  - no pole from a higher tier passes through it.
- An item's drawn part starts at its pole (the symbol's left end), so the poles of items further left never run under items already placed. The left-most of a crowded cluster rises highest, like a staircase:
  ```
  ┌── Halloween
  │┌── DST ends
  ││      ┌── Thanksgiving
  ```
- An item that would run past the figure's right edge moves left just enough to fit, keeping its pole at its x. Items left of it whose poles it covers are placed after the rest, as low as they fit without overlapping. Their poles may then pass behind it, the one case where poles cross items.
- No cap on tiers: the strip grows (and the plot shrinks).
- Scene order is left to right, by where each item's box starts, so arrow keys step across the strip.

## Implementation

- `LegendTraceInput.at: { axis: XAxisId | 'paper', x: unknown } | null`, from `legendx` in `legendInput` / `shapeLegendInput`.
- `ResolvedLegend.placement: 'box' | 'x'`; `schema.ts` adds `legend.placement`, `Trace.legendx` and `ShapeLayout.legendx` (strict mode checks them).
- `layoutLegend` takes the items' pixel x (`at: (t) => number | null`) and, for `'x'`, lays the strip out instead of plotly's box. It reuses the item measurement and item-building code. Its push is the top margin only.
- `layoutPasses`: with `'x'`, the legend is laid out after the axes in each pass, from their x mapping (`Mapped.abs`). Its push (vertical only) doesn't move the x mapping, so the passes settle.
- `LegendItemScene.pole: { x, y1, y2, color } | null`. `LegendLayer` draws the poles under the items, at each item's opacity (half when toggled off, faded with the item).

## Tests

- Unit (`legend.test.ts`):
  - the tier rule: the /days cluster's staircase;
  - non-overlap and no crossing, over a seeded random sweep;
  - the right edge;
  - unplaced items packed from either side;
  - an x off the range.
- Gallery: a day-of-year figure with its holidays' items at their x, wide and narrow (more tiers).
- e2e (`e2e/legend-targets.spec.ts`), on a /days-like fixture:
  - each item's pole meets its x on the plot's edge, and no two items overlap;
  - a swatch toggles and goes hollow, and a label pins;
  - tips and `onLegendItem` work as on the row legend;
  - arrow keys step left to right;
  - "next" moves the x's (realigned rows) and the items follow.
