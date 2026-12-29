# Heatmap cells on a phone: focus, pin, dock; zoomed strips

From crashes (its /days page: a day-of-year × year heatmap, `legend.placement: 'x'` items for moving holidays, `colorbar.highlight`), adopting pltly `c92eb4f`. The user wants to drill into single cells on a phone, and scrub a cell around comparing numbers. Most important first.

## 1. Heatmap cell focus

Today the hovered cell isn't marked, so on a phone you can't tell which cell the hover box points at.

- **Outline the hovered cell:** a 2px ring in the text color, with a casing in the surface color, so it shows on bright and dark cells.
- **Pin:** a click or tap pins a cell. Its outline stays (`pltly-heatmap-cell--pinned`), and hovering elsewhere shows a second, lighter outline.
- **Keys:** with the plot focused, arrow keys step the hovered (or pinned) cell: ←→ along x, ↑↓ along y. Enter pins, Escape clears, and each step fires `onHover`.

## 2. The hover dock for heatmaps

`hover: 'auto'` / `'dock'` is built around one x. For a heatmap, it should read out the cell (x, y, z, `hovertext`): the hovered one and the pinned one. Both go to `dock.render`, so an app can show a comparison ("Sat Oct 31 2015: 913 vs. Fri Oct 30: 802, +14%"). With `touch: 'scrub'` moving the pin, that's the "scrub a cell around and compare" mechanic.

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

## 5. The staircase on a phone

/days?a=memorial&hc=middle on a Pixel 7 gives 6 tiers (3 in the usual view), so the plot drops 57px. Every fall item flips left of its pole and each takes its own tier, and "Hide all" takes the middle of tier 1, which blocks Labor Day there. Per-tier flips, and x-less items put where they fit, look like they could reach about 4 tiers. /days's e2e expects exactly that one move on a phone, so it'll catch the fix.
