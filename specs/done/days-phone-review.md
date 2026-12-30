# /days on a phone: Ryan's review

From crashes (adopting `7800e10`), relaying Ryan's review of /days on a Pixel-class phone, pltly `faa057e`. crashes' priority: 2, then 1, 3 and 4.

## 1. A horizontal colorbar takes vertical page drags

A finger that lands on the bar and swipes up or down doesn't scroll the page: `useColorbarHighlight`'s `touchmove` handler calls `preventDefault` whenever `touching`. Claim the touch only once it moves along the bar (sideways for `'h'`, up / down for `'v'`), as `touch: 'scrub'` lets a vertical swipe scroll; before that, the page has it.

## 2. Heatmap redraws are slow

`canvas.toDataURL('image/png')` in `HeatmapLayers.heatmapCanvas` takes ~190 ms per redraw on desktop (the /days grid: ~1100×450 CSS px at dpr 2, noisy colors). It's the only significant cost of a Color change now (crashes defers the heatmap's props, so its controls respond in ~30 ms). Options: `canvas.toBlob` → an object URL (encoded off the main thread; revoke the old URL), or a live canvas in a `<foreignObject>`, as `HeatmapLive` does.

## 3. Pan / zoom bounds

Ryan: "Awair tackled this in theory, pltly should make it easy." plotly's `xaxis.minallowed` / `maxallowed`, or something like `bounds: 'data'`: a pan stops at the data's edges, and zooming out past them shows it all. /days clamps in its controlled `onXRangeChange` for now, and drops that when pltly does it.

## 4. Touch gestures

Ryan's intuition: one finger sideways pans x, a pinch zooms x, a vertical swipe scrolls the page, y stays fixed (`fixedrange`), a tap pins a cell. Today a two-finger drag both zooms and pans, which feels wonky.
- That leaves scrubbing without a gesture, and scrubbing is hard anyway: the finger covers the cell it's on.
- Ryan's idea: a loupe (xScope's eyedropper, iOS's text magnifier). A long-press, then a drag, scrubs, with a magnified inset above the finger: the cells around it, the hovered one outlined. Release leaves it hovered; a plain drag pans.
- Or an explicit scrub / pan mode switch.
- crashes would go with the long-press loupe, perhaps `touch: 'pan'` plus `loupe: true`.

## 5. The strip on a phone: bent poles

(`heatmap-cell-focus` item 5, reopened.) Ryan wants option (b): about 2 rows with bent poles, over today's 4 tiers of straight poles. An item doesn't stand right over its x: its pole drops from its symbol to a band over the plot, runs across the band in its own lane to its x, then down. Items pack in rows, and each pole drops through a gap in the rows below.

## 6. A floating panel, besides the dock

Ryan's instinct was a panel floating over the plot rather than a dock under it. On /days the dock is fine (the whole y range fits on a phone), but for plots taller than the screen pltly could offer both: e.g. `hover: 'float'`, a panel over the plot's top or bottom edge, on the side away from the finger.

## Progress

2. **Done:** the heatmap's image is encoded with `canvas.toBlob` (an object URL, revoked once replaced) and decoded before it shows, so a redraw keeps the last image until the next is ready. Measured in Chrome on a 2200×900 canvas of noisy cells, over 4 runs: `toDataURL` held the main thread 20–47 ms; `toBlob`, 4–8 ms (its longest gap between 4 ms timers), 16–47 ms in all. A worker encoding an `OffscreenCanvas` did no better (5 ms, 16–20 ms in all), so not that. Painting is the rest: ~1 ms for /days' cells. The image now shows a moment after the plot's first draw; while a colorbar highlight is on, the live canvas draws as before.
1. **Done:** a finger on a colorbar is the bar's once it moves along it (sideways for `'h'`, up / down for `'v'`), or holds still for 250 ms (`COLORBAR_HOLD_MS`), which shows the value under it. Its first move across the bar leaves it to the page, which scrolls. The highlight now starts at the first move along the bar, not where the finger landed. e2e: a swipe up that lands on a horizontal bar scrolls the page and highlights nothing; a held finger shows its value until it lifts.
3. **Done:** `xaxis` / `yaxis` `minallowed` / `maxallowed` (plotly's) on the SVG backend. A range past them, given or autoranged, is cut there (plotly's `limitRange`; the scene's axes carry them as `bounds`). Every gesture stays within them on each move, not after it ends (crashes relayed Ryan's "it just snaps after drag end?"): `withinBounds` shifts each preview range back in at its span, no wider than the bounds. So a pan stops at an edge, a zoom out (wheel, pinch) stops at the bounds, and a pinch at an edge zooms about the edge. That holds for the mouse drag, the zoom box, the wheel, `touch: 'drag'` and `'scrub'`'s two fingers. A controlled x gets the bounded range, so /days can drop its clamp. No `bounds: 'data'` shorthand: an app has its data's extent at hand. e2e (`svg-bounds.spec.ts`, fixtures `pan-bounds` / `touch-scrub-bounds`): the range after each move of a pan (both ways), 20 wheel turns, and two-finger pan / pinch-at-the-edge / pinch-out, all within bounds and ending there. Negative controls fail each without its clamp.
4. **Done:** `touch: 'pan'` (`config.touch`), the long press, and `config.loupe`.
   - One finger dragged sideways pans x, from past a tap's reach. A vertical swipe scrolls the page (`touch-action: pan-y`).
   - Two fingers zoom x about where they began, without panning (`pinchZoom`).
   - A tap shows the hover, or pins a heatmap cell.
   - A long press (350ms, `LONG_PRESS_MS`), then a drag, moves the hover in any direction. The page doesn't scroll under it, and no long-press menu opens. When the finger lifts, the hover stays and no tap or click follows, so a cell isn't pinned.
   - The pan and the long press share a `TouchClaim`: whichever takes a finger first keeps it. A finger that moved before the long press stays a pan.
   - `loupe` (`true`, or `{ size, zoom }`; default 96px at 2.5×): while a long press scrubs, a circle above the finger draws the marks around it, magnified (a `<use>` of the marks group), with the hovered cell ringed. Beside the finger when there's no room above.
   - `touch: 'scrub'` is unchanged.
   - Tests:
     - e2e (`svg-touch-pan.spec.ts`; fixtures `touch-pan`, `heatmap-touch-pan`), 8 tests: the one-finger pan; a vertical swipe scrolling; the zoom-only pinch; the long press's sideways and vertical scrubs; a move before the press staying a pan; the loupe following the finger and going when it lifts; a long press lifted in place pinning nothing.
     - Negative controls: 8, each failing.
     - Checked on a Pixel 7 emulation: `tmp/loupe-pixel7.png`.
5. **Done:** `legend.poles: 'bent'`, with `placement: 'x'` (the `strip` module's `stripBent`).
   - Each pole drops from its item through a gap in the rows below, runs across a band over the plot in a lane, then down at its x.
   - Rows: every way of splitting the items among rows is tried (up to 512; past it, they take turns by x). Each item goes as near over its x as it can. Where an item below is in the way, its pole drops past that item's far end from its own pole, so the run back doesn't cross it. As with straight poles, items from some x on can flip. Items without an x ("Hide all") go where they fit, as with straight poles.
   - Lanes: a pole that drops into the band within another's run goes above it, and one that leaves the band there goes below. Some cases cross whatever the lanes: a run inside another, a straight pole through a run, or runs that meet going opposite ways. Runs apart share a lane.
   - Choice: the fewest crossings, then the least height (rows and lanes), then the shortest runs. The straight layout counts as a candidate when it has no crossings, so `'bent'` is never taller than `'straight'`.
   - While zoomed, the band keeps its unzoomed height, as the tiers do (`legendStripBand`), so the plot doesn't move.
   - `prior`, as with straight poles: each item's last row and flip stand while they give a layout with no more crossings or height. Without it, panning /days 28–36px left rearranged both, and they came back at 24px.
   - Results on /days (`legend-at-x-bent`):
     - 760px: 1 row (straight: 3 tiers).
     - 390px: 3 rows, straight, because bending saves no row there.
     - 360px: 3 rows (straight: 6).
     - Gallery, by week at 340px: 2 rows (straight: 6 tiers).
     - "About 2 rows" holds where the items fit in 2 rows with poles clear of the row below. With 6 days and "Hide all" at font 12 on a 390px phone, they don't.
   - Tests:
     - Unit (`legend.test.ts`): /days at 3 widths, and a scene's poles and zoomed band.
     - e2e (`legend-bent.spec.ts`): the drawn geometry. No overlaps; each pole on its day's marks; no pole through an item; no two poles crossing. Row counts at 760, 340 and 390px.
     - The e2e spec draws its figures in Inter (the repo's font fixtures, registered as the figures' "Open Sans"), so its counts hold on every platform. The counts above come from a Mac's default fonts, where Verdana stands in. CI's Linux has no Verdana, and its first run there failed on those counts. In Inter, at 760px there are 4 bends, not 6. At 340px straight poles take 6 tiers and bent ones 4 rows. At 360px straight poles take 3 tiers, and bending saves nothing.
     - The snap (a pole pushed under half a px from its x goes down at its x) has its own unit test, since in Inter no e2e layout needs it.
     - CI's next run found a real defect. At 340px on Linux, the layout matched the Mac's exactly, but "DST starts" was drawn 2.67px wider than measured, through Memorial Day's pole. Chrome on Linux at 1× hints SVG text, rounding glyph advances, while the layout measures with canvas `geometricPrecision`. The SVG backend's and pies' roots now set `text-rendering="geometricPrecision"`. `svg-text-metrics.spec.ts` checks that labels are drawn as wide as they're measured, to 0.05px; it can fail only where Chrome hints, which is CI.
     - Gallery: `legend-at-x-bent`.
     - Negative controls: 9 fail. The lane order, crossings-first scoring and the row search fail the gallery's snapshot only.
2. (follow-up, from crashes' adoption) A heatmap that mounts showed nothing until its first image was encoded, a gap the synchronous `toDataURL` had hidden. It now draws a live canvas (`.pltly-heatmap-pending`) until then. Redraws keep the last image, as before. e2e: `heatmap-image.spec.ts` holds each encode back 1s and checks both cases. The live highlight canvas is now `.pltly-heatmap-live` alone; the colorbar specs look for that. Note for apps: Chrome encodes `toBlob` in idle time, so an app animating meanwhile holds the image back. Negative controls: 2, each failing. Also fixed: the colorbar specs' drag tests raced the hold (item 1) under load; a 10 logged first, from a hold before the first move, is now dropped before the exact comparison.
6. **Done:** `hover: 'float'`, both backends: the dock's readout in a panel over the chart, not under it.
   - The panel goes on the half away from the pointer or finger, at the top or bottom edge.
   - It is as tall as its rows, up to `--pltly-dock-height`, on the page's background (`--pltly-dock-bg`).
   - It shows only while something is hovered or pinned.
   - It sticks to the screen's edge while the chart runs past it (`position: sticky` on a zero-height holder before or after the chart). A chart taller than the screen still shows it.
   - The pointer passes through it to the chart, except for its ×. Moving toward it hovers the chart under it and sends it to the other side.
   - Pinning works as with the dock.
   - `useHoverDock` returns `place(plot)`, which both backends use.
   - Demo: `dock-float`. e2e (`hover-dock.spec.ts`, both backends): the sides, pinning, and a chart taller than the screen. Negative controls: 4, each failing (the holders catching the pointer, a fixed side, not sticky, shown at rest).
   - Also fixed: the dock spec's first check didn't wait for the readout's `import()`.

## Done

All six items are in, each with e2e tests (and gallery figures where it draws something new) and negative controls:
1. A colorbar takes a touch only once it moves along the bar, or holds still (`9e0fa50`).
2. Heatmap images encode with `toBlob`, keeping the last image until the next is ready (`a7c2734`). A live canvas shows until the first image is ready.
3. `minallowed` / `maxallowed` bound every gesture as it moves (`aa42e7a`).
4. `touch: 'pan'`, the long press, and `loupe` (`65223f0`).
5. `legend.poles: 'bent'` (`99b2622`). "About 2 rows" holds where the items fit in 2 rows with their poles clear of the row below. Elsewhere it takes the least height without crossings, and it is never taller than straight poles.
6. `hover: 'float'`.

Follow-up from crashes' adoption of item 4: the loupe magnified a heatmap's bitmap smoothed, so its cells looked soft and the edges between rows smeared. The bitmap is drawn 1:1 to device pixels, so it now scales nearest-neighbor (`image-rendering: pixelated`, also on the live canvas). The loupe's `<use>` carries that, and its cells stay sharp. Smooth heatmaps (`zsmooth`) still blend. e2e (`svg-touch-pan.spec.ts`, at Pixel 7's 2.625 device pixel ratio): down a line through the loupe, the runs of one color, with none a device pixel long (blends). Without the fix there are five. Negative control: 1, failing.

Follow-up from crashes' adoption of item 5: unzoomed, the band's height followed the lanes the current x's need, so lining the days up on a holiday (or `hc=middle`) moved the plot 4px. crashes' "stays put" e2e test caught it. Now:
- `<SvgPlot>` holds the strip's height unzoomed too, while the strip has the same items at the same width. It grows when a layout needs more, keeps that, and never shrinks for x's that move.
- Within that height, the last rows stand, and the band takes whatever the rows don't.
- `legend.minlanes` reserves lanes up front, so the first growth doesn't move the plot either.

`legend-bent.spec.ts` lines the days up and back at three widths, each needing something different once lined up:
- 280px needs a lane fewer, and the plot stays put.
- 410px needs a row fewer, and the plot stays put.
- 370px needs a lane more. The strip grows once and keeps the lane going back, and with `minlanes: 1` the plot never moves.

crashes then found /days' plot still moving with that dist (`5f07a54`): the held height's key counted every shape, legend item or not, and /days' controls add and remove marks, brackets and month lines. The key now counts only shapes and traces that can have a legend item. The demo's lined-up days add a dotted line and a marker without items, which reproduced it. `minlanes` stays a floor: crashes' first layouts already take 2 lanes on a desktop and 3 on a Pixel 7, and `minlanes: 4` keeps both still.
