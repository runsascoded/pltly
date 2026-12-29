# Heatmap cells on a phone: focus, pin, dock; zoomed strips

From crashes (its /days page: a day-of-year × year heatmap, `legend.placement: 'x'` items for moving holidays, `colorbar.highlight`), adopting pltly `c92eb4f`. The user wants to drill into single cells on a phone, and scrub a cell around comparing numbers. Most important first.

## 1. Heatmap cell focus

Today the hovered cell isn't marked, so on a phone you can't tell which cell the hover box points at.

- **Outline the hovered cell:** a 2px ring in the text color, with a casing in the surface color, so it shows on bright and dark cells.
- **Pin:** a click or tap pins a cell. Its outline stays (`pltly-heatmap-cell--pinned`), and hovering elsewhere shows a second, lighter outline.
- **Keys:** with the plot focused, arrow keys step the hovered (or pinned) cell: ←→ along x, ↑↓ along y. Enter pins, Escape clears, and each step fires `onHover`.

**Done** (as planned, with two changes):
- A tap's hover gets no ring: its cell is the click's. Otherwise un-pinning with a tap would leave a ring on a cell the dock doesn't show.
- A click's focus gets no ring around the panel. Chrome takes a script's `focus()` as `:focus-visible` when nothing had focus before.
- Tests: `hover.test.ts` (`cellBox`, `stepCell`, `middleCell`); `e2e/heatmap-cells.spec.ts` (mouse, keyboard). The demo's `heatmap-cells` fixture is /days with a date per cell (`hovertext`) and `hover: 'auto'`.

**Plan:**
- **Where:** `HoverLayer` draws the outlines, over the marks and under the hover labels. It draws one for each hovered heatmap point, and one for the pinned cell; both are clipped to the panel.
- **Look:** a 2px ring in the font color, just outside the cell, with 1px of the plot's background on each side. Cells on /days are about 1px wide on a phone, so the ring must not cover the cell. While a cell is pinned, the hovered one's ring is at half opacity.
- **Pin:**
  - `HoverLayer` owns it unless `SvgPlot`'s `pinnedCell` is given. A given pin is only shown: clicks still emit `onClick`, and the dock decides.
  - A click or tap on a cell toggles it: the same cell unpins, another moves the pin.
  - Escape, or a click outside the plot, unpins.
  - `clickmode: 'none'` turns pinning off.
  - It's a `{ trace, cell: [row, column] }`, as hover events give it: `curveNumber` and `pointNumber`.
- **Keys:**
  - A tab stop over the heatmap's panel. Keyboard focus hovers the pinned cell, else the last one, else the middle one.
  - Arrows step in screen directions, within the visible range, skipping cells that don't hover (gaps, with `hoverongaps: false`). Each step is a hover at the cell's center, so it fires `onHover`.
  - Enter or Space clicks the hovered cell: it pins, and emits `onClick`. Escape clears.
  - A click on a cell focuses the tab stop, without a ring, so arrows work after it.
  - The stepping (`stepCell`) and boxes (`cellBox`) are pure, in `hover.ts`.

## 2. The hover dock for heatmaps

`hover: 'auto'` / `'dock'` is built around one x. For a heatmap, it should read out the cell (x, y, z, `hovertext`): the hovered one and the pinned one. Both go to `dock.render`, so an app can show a comparison ("Sat Oct 31 2015: 913 vs. Fri Oct 30: 802, +14%"). With `touch: 'scrub'` moving the pin, that's the "scrub a cell around and compare" mechanic.

**Done** (as planned). On a phone, as e2e: a tap pins a cell in the dock, a scrub hovers another under it, and the dock's ×, or a tap on the pinned cell, unpins.

**Plan:**
- **Cells:** when a hover's point is a heatmap cell, the dock keeps the hovered cell and the pinned cell, not x keys. Their values are re-read from `data` on each render.
- **`DockReadout`:**
  - `x`, `label` and `rows` describe the pinned cell, else the hovered one: one row, its trace's name and z.
  - `cells: { hovered, pinned }` gives both, as `DockCell`s: `{ trace, cell, x, y, z, text, label }`, where `text` is `hovertext`, else `text`.
  - The default render shows the pinned cell, then the hovered one when it differs. An app's `dock.render` can compare them.
- **Pin:** the dock owns it, and `SvgBackend` passes it to `SvgPlot` as `pinnedCell`, so the outline and the dock agree.
- **Touch:** a tap pins. A scrub (`touch: 'scrub'`) moves the **hover**, not the pin: on a phone, that's the only way to compare a scrubbed cell with a pinned one. (For an x, the dock's scrub still moves the pin.)

## 3. Pinch zoom on a heatmap (maybe a bug)

/days has `modules: [heatmap, pan]`, `config: { touch: 'scrub', doubleClick: 'reset' }`, `dragmode: 'zoom'` and `yaxis.fixedrange: true`.

- Mouse box zoom works, and so does a one-finger scrub.
- Two fingers spreading in Pixel 7 emulation, sent through CDP `Input.dispatchTouchEvent` as in `e2e/svg-touch-scroll.spec.ts`, don't zoom. The events: both points down, 10 moves a frame apart, then up.
- It may be the harness. Repro: `node ~/c/hccs/crashes/wt/svg/www/tmp/days-zoombox.mjs out.png "" phone` against `http://m3:4017/days`.

**Found:** it was the harness, though the fingers' start exposed a gap. The script puts the fingers 20px apart, under `MIN_PINCH` (24px). Fingers that close along x count as stacked, and a stacked gesture only pans, for its whole length. Real fingers side by side start farther apart, so /days zooms with them; the demo's `heatmap-cells` fixture zooms under Pixel 7 emulation with fingers 60px apart.

**Fixed anyway:** fingers that start stacked and then spread now pinch from the moment they're 24px apart. The pinch rebases there, from the panned range and the fingers as they are then, and stacked fingers still only pan.
- e2e:
  - `svg-touch-scroll.spec.ts`: fingers 20px apart, spread, zoom about their midpoint;
  - `heatmap-cells.spec.ts`: a pinch on the heatmap under Pixel 7 zooms x, and y stays.

## 4. `legend.placement: 'x'` while zoomed

- **Off-range items:** items whose `legendx` is outside the visible x get packed into the strip at misleading places. Zoomed to Oct 15 – Nov 30, Labor Day sits right beside DST ends, and DST begins and Memorial Day sit at the left edge, looking in range. Either pin them to the nearer edge with an arrow ("← Labor Day"), or leave them out of the strip while they're off the range.
- **Height:** the strip's tier count changes with the zoom (2 → 1), so the plot jumps up. Keep the strip's unzoomed height while zoomed.

**Done:**
- Off-range items are left out of the strip while they're off the range: `layoutLegend`'s `at` says `'off'` for them, versus `null` for items with no x, like "Hide all", which stay. An edge arrow would still read as standing over an x.
- Height: zoomed or panned, `<SvgPlot>` passes the unzoomed strip's tier count (`scene.legend.tiers`) as `legendStripTiers`, the strip's least height, so the plot stays put. It can still grow taller, if the zoom makes items crowd. Unzoomed, it's whatever the layout needs. A controlled `xRange` counts as unzoomed: the app owns that range.
- Tests:
  - unit: `legend.test.ts`;
  - e2e: `heatmap-cells.spec.ts`, where a zoom box over days 160–290 leaves "Hide all" and Labor Day, at the same plot top, and a double-click brings them all back.

## 5. The staircase on a phone

/days?a=memorial&hc=middle on a Pixel 7 gives 6 tiers (3 in the usual view), so the plot drops 57px. Every fall item flips left of its pole and each takes its own tier, and "Hide all" takes the middle of tier 1, which blocks Labor Day there. Per-tier flips, and x-less items put where they fit, look like they could reach about 4 tiers. /days's e2e expects exactly that one move on a phone, so it'll catch the fix.

**Found:** 6 tiers is the fewest with no crossings, so per-tier flips can't help. From crashes' page (393px wide):
- The poles stand at 110, 175, 256, 304, 307 and 322px. Neighbors are 65, 81, 48, 3 and 15px apart.
- The items are 84–109px wide, wider than any of those gaps. Every item, flipped or not, covers a neighbor's pole, except the leftmost one flipped (DST begins).
- A pole may pass only through items above it, not below. So the lowest tier can hold only DST begins (and "Hide all", which has no pole). The next holds only Memorial Day, flipped, and so on: one item per tier. That's the staircase.
- `stripTiers` on these numbers gives that layout.
- "Hide all" sits in tier 0, in a gap (178–228px), and blocks nothing: Labor Day can't go in tier 0 anyway.

Fewer tiers need one of:
- **Crossings:** 4 tiers if Memorial Day's pole may pass through "Labor Day":
  - tier 0: DST begins, Labor Day;
  - tier 1: Memorial Day, Halloween;
  - tier 2: DST ends;
  - tier 3: Thanksgiving.
- **Bent poles:** an item doesn't stand right over its x. Its pole drops from its symbol to a band over the plot, runs across the band in its own lane to its x, then down. Items then pack in rows (2 here), and each pole drops through a gap in the rows below. That's about 2 rows plus a band of lanes, ~55px against 6 tiers' ~115px.
- **Shorter items** (a smaller font, or short names) on a phone: the app's call. Halloween and DST ends are 3px apart, so they'd still need tiers of their own.

**Reopened** as `specs/days-phone-review.md` item 5: Ryan wants the bent poles (option b) after all, about 2 rows over 4 tiers. What follows was crashes' first report.

**Dropped:** /days no longer needs it. In review, Ryan moved marks to one all-or-none eye by the chart title, so the strip has no "Show all" / "Hide all" and its items only align. Its phone strip is 4 tiers in every view, a=memorial&hc=middle included, and crashes' 18-step "stays put" test moves the plot in none of them (crashes, adopting `7800e10`). Bent poles remain the way to fewer tiers if another strip gets this crowded.

## Done

Items 1–4 shipped (`heatmap-cell-focus`'s commits through dist `7800e10`); item 5 moved to `specs/days-phone-review.md`.
