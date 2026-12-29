# Legend items at their x (`legend.placement: 'x'`)

## Context

crashes' /days heatmap has a row per year, and a column per day (about 366 columns, ~3 CSS px each on desktop) or per week (53). It marks moving days (DST switches, holidays) on each row, using shapes with legend items (`shapes[].showlegend`). Each day's legend item should stand above that day's columns, not in a row at the top left. The days move a few columns from row to row, so crashes passes the median column.

Items crowd: Halloween (Oct 31) and "DST ends" (~Nov 3) are 3 columns (~10px) apart, and Thanksgiving is a few weeks later. The x changes when the rows are lined up on another day, so it's data the app passes on each render.

Everything the row legend has must keep working: swatch / label targets (`legend.swatch` / `label`), tips (`legendTip`), toggling and hollow-when-hidden, the keyboard, and `onLegendItem`.

SVG backend only: plotly's legend has nothing to extend, and /days is on the SVG backend.

## API

- **`layout.legend.placement: 'x'`** (pltly's; default: plotly's box). The legend becomes a strip directly above the plot area, its height pushing the top margin.
- **`legendx`** on traces and shapes: the item's x, in its x axis's data units (dates, categories and numbers convert as the axis converts the trace's own `x`). A trace uses its `xaxis`. A shape uses its `xref`, where `'paper'` is a fraction of the plot's width.
- An item with an x stands over it, joined to the plot's top edge by a thin line (its *pole*) in the item's color. The pole rises to the item's symbol, whose left end it meets, so a line swatch reads as a flag: `┌── Halloween` (or, flipped, its right end: `Halloween ──┐`).
- Some items go in the strip without a pole: those with no `legendx`, or one off the x axis's range (zoomed away), and "Hide all" / "Show all". They're packed from the side `legend.x` / `xanchor` give (left by default), wherever they fit.
- `legend.y`, `yanchor`, `orientation`, `maxheight` and groups' gaps don't apply. `bgcolor`, `bordercolor` and `borderwidth` draw a box around the strip.

## Layout

- Tiers stack up from the plot, tier 0 nearest it.
- An item with an x stands over it, its symbol's left end at it, its text to the right. Or **flipped**: its text first, its symbol after, the pole at the symbol's right end (`Halloween ──┐`). Flipping lets an item near the right end stay over its x, and lets a crowd spread both ways.
- Each item goes in the lowest tier where:
  - (a) it doesn't overlap another item (with a gap);
  - (b) no pole from a higher tier passes through what's drawn of it;
  - (c) its own pole passes through nothing drawn below it.
- Unflipped items are placed right to left, then flipped ones left to right, so each is drawn away from those placed, and later poles clear them. A crowd of unflipped items rises leftward, a crowd of flipped ones rightward:
  ```
  ┌── Halloween
  │┌── DST ends
  ││      ┌── Thanksgiving
  ```
- Where no tier has all three, the item takes the lowest with (a) and (b): its pole crosses an item, counted as a *crossing*. An item that doesn't fit on its side of its x (at either end of the figure) moves in. If its pole still meets its symbol (a few px), that's fine; if the pole then misses the symbol (through its own text, or off its end), that's a crossing too.
- **Which items flip**: a search. With up to 8 items with an x, every choice of flips (256 layouts at most, each a greedy pass); with more, each split (n + 1 layouts), the items left of it unflipped and the rest flipped. The layout kept has the fewest crossings, then the fewest tiers, then the fewest flips. On /days at 900px that's two tiers (Labor Day and Halloween flipped); at 390px three.
- Items with no x then go from `start`, each in the lowest tier where (a) and (b) leave room.
- No cap on tiers: the strip grows (and the plot shrinks).
- Scene order is by the x each item stands over (an item with none, by where its box starts), so arrow keys step through them in order, however they flip.
- The symbol's slot defaults to 16px for this placement (the box legend's is 30px, plotly's `itemwidth`), as wider items crowd into more tiers. `legend.itemwidth` overrides it.

## Implementation

- `LegendTraceInput.at: { axis: XAxisId | 'paper', x: unknown } | null`, from `legendx` in `legendInput` / `shapeLegendInput`.
- `ResolvedLegend.placement: 'box' | 'x'`; `schema.ts` adds `legend.placement`, `Trace.legendx` and `ShapeLayout.legendx` (strict mode checks them).
- `layoutLegend` takes the items' pixel x (`at: (t) => number | null`) and, for `'x'`, lays the strip out instead of plotly's box. It reuses the item measurement and item-building code. Its push is the top margin only.
- `layoutPasses`: with `'x'`, the legend is laid out after the axes in each pass, from their x mapping (`Mapped.abs`). Its push (vertical only) doesn't move the x mapping, so the passes settle.
- `LegendItemScene.pole: { x, y1, y2, color } | null`. `LegendLayer` draws the poles under the items, at each item's opacity (half when toggled off, faded with the item).
- `LegendItemScene.flipped: { edge } | null`: a flipped item's text comes first. `edge` is where its label's hit region ends and its swatch's starts, so tips and clicks find the swatch on the right.
- `stripTiers(items, bounds)` (exported, for tests) does the layout: each item's `PoleGeometry` (where its pole meets it, and its symbol's extent) and width in, its tier, box and flip out.

## Tests

- Unit (`legend.test.ts`):
  - the /days cluster, in two tiers with two items flipped;
  - non-overlap and no crossing, over a seeded random sweep;
  - the right edge: a crowd there flips; past 8 items, the splits; an item a few px past it moves, unflipped;
  - an item too wide for either side: the last-resort crossing;
  - unplaced items packed from either side;
  - in a figure: poles at their x, an x off the range.
- Gallery: a day-of-year figure with its holidays' items at their x, wide and narrow (more tiers).
- e2e (`e2e/legend-at-x.spec.ts`), on the demo's `legend-at-x` fixture (/days-like, by day):
  - each item's pole meets its day's marks at the plot's edge; no two items overlap; no pole crosses an item; the tiers and flips;
  - a swatch hides its day's marks, the item and its pole at half opacity and hollow; its tip says what a click does; `onLegendItem` logs it;
  - arrow keys step through the items in order;
  - "next" lines the rows up on Thanksgiving, and the items follow;
  - on a phone (390px): three tiers, the same rules.

## Done

Landed as specified, with these changes from the first draft:

- **Flips.** The first draft placed every item right to left with its text to the right, and let poles pass behind an item clamped at the right edge. Items near the right end, and crowds, now flip instead (text before the x), chosen by a search over flips (every choice up to 8 items, each split past that) for the fewest crossings, then tiers, then flips. On /days that's two tiers at 900px (it was three) and three at 390px, with no crossing.
- **Moved items.** An item moved in from an end is fine while its pole still meets its symbol; past that it counts as a crossing, which the search avoids.
- **Order.** Items are ordered by the x they stand over (not their box's left edge), so the keys go in date order however items flip.
- **16px slot** by default for this placement (`legend.itemwidth` overrides it).
- e2e lives in its own file, `e2e/legend-at-x.spec.ts`, on the demo's `legend-at-x` fixture (`svg-interact.html?fixture=legend-at-x&backend=svg`), whose "next" lines the rows up on Thanksgiving. The gallery has the figure by week, at 560px and 340px.
- Negative controls (`tmp/nc/run-legend.py`, `atx …`): the push, the post-axes layout, the range check, drawn poles, rules (b) and (c), the flip search and splits, the missed-symbol crossing (and that a move alone isn't one), the order, the flipped build, its swatch region, the 16px slot. Each fails its test.

## Follow-ups (from crashes, adopting it)

- **Stable tiers.** On /days, lining the rows up on Thanksgiving moved Halloween's and DST ends' columns by one or two, and the two swapped tiers, so the item just clicked jumped. `stripTiers` now takes each item's last tier and flip (`prior`, by name), and keeps them when every item with an x has one and they still give a layout with no overlap, in tiers from 0 up with none empty, and no more crossings or tiers than a fresh search. Otherwise it searches again. The tier cap is so a phone turning sideways doesn't keep its 6 tiers when 2 would do.
  - `scene.legend.strip` records each item's tier and flip, and `LayoutSceneOpts.legendStrip` passes them in. `<SvgPlot>` passes its last scene's. A static render has none, so it searches as before.
  - It's the default for `placement: 'x'`, with no option.
  - A tier an item left empty closes up.
  - The demo's third view nudges Halloween's and DST ends' marks 4 columns apart. A fresh layout (`&n=2`) would swap Labor Day's and Halloween's tiers; reached by "next", they stay. (`?n=` opens any fixture on a "next" view.)
- **Hover tint.** While the pointer is over it, the hit region a click would act on is tinted with the legend's text color at 0.14, rx 3: the swatch, the label, or the whole item. A part whose click does nothing built in isn't tinted. A finger tints it only while it's down: pointer events leave as it lifts, so unlike CSS `:hover` on a phone, the tint doesn't stick. Any hovered region has `pltly-legend-hit--hover`, for an app's own style. Custom items show their own state.
- **Tips over the strip.** A strip item's tip goes over the whole strip, centered over its part, so it doesn't cover an item in a tier above.
- Not changed: on a Pixel 7 with the rows on Thanksgiving, the 6 items stand in 6 tiers. At that density, that's the layout without crossings.
- Tests:
  - unit: `prior` kept (and with an empty tier, closed up), swapped x's, extra tiers, overlapping, a new item;
  - e2e: the nudged view (kept vs. fresh), the tint (swatch yes, label no), the tip's place, no tint after a tap.
- Negative controls (`stable …`, `tint …`, `tip over strip`) each fail their test.
