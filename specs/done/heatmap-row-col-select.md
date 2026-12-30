# Heatmaps: pick out rows and columns (hover, pin, drag a range)

Status: proposed 2026-12-30, from the `~/c/hccs/crashes` session (`/days`, on pltly `ffad1c8`). SVG backend only.

## Why

crashes' `/days` is a heatmap of 25 years (rows) × 366 days (columns), with a line under it averaging each column over the years. A tapped cell's row and column stand out (`hovercross`: the rest faded, the two brightened, widened, outlined). The owner wants to pick out rows and columns themselves, not only through a cell:

- **One column, kept:** hovering the line under the grid shows its column (`pointCrossAt`). A tap on a phone pins the point, and the column stays. On desktop, a click doesn't pin it: after a click and moving the mouse off, nothing stays.
- **One row:** the y axis's labels (the years) as handles. Hovering one shows its row; clicking pins it.
- **Several:** click and drag along the years, or along the line under the grid, to pick out a run of rows or columns. That gives a focused comparison. Example: with the grid in weeks, lined up on the end of DST, the weeks just before it are blue and the weeks after are red. That's easy to see in those few columns, and hard with the whole grid in view.

## Behavior

### Rows (the y axis's labels)

- The handle for a row is its band of the y axis's label margin, so a row with no tick label (`/days` labels every other year) has one too.
- **Mouse:**
  - Hover a row's band and its row stands out: the row half of `hovercross`, in the trace's styles.
  - A click picks the row, and a click on a picked row lets it go.
  - A drag along the bands picks the rows it covers.
  - Shift-click extends the run to the clicked row. Cmd/Ctrl-click adds or removes one row.
- **Touch:**
  - A tap picks a row, and a tap on a picked row lets it go.
  - A swipe still scrolls the page: that margin is where `scrub: 'any'` leaves the page its scroll.
  - A long press, then a drag, picks a run.

### Columns (the line under the heatmap)

The line under the heatmap is a trace on the heatmap's x axis, in its own panel (the `pointCrossAt` case).

- **Mouse:**
  - Hover shows the column (as today).
  - A click picks that column (desktop's equivalent of the tap that pins the point today).
  - A drag along the line's panel picks the columns it covers. It doesn't box-zoom there; a box drawn on the grid still zooms.
  - Shift-click and Cmd/Ctrl-click work as for rows.
- **Touch:**
  - A tap picks a column (as today, via the pinned point).
  - A drag scrubs (as today).
  - A long press, then a drag, picks a run.

### How picked rows and columns look

- They stand out in the trace's `hovercross` styles, as a hovered row or column does.
- **Rows and columns together:**
  - With rows and columns both picked, the rows and the columns show and the rest fades: their union, like `row+column`.
  - With only rows picked (or only columns), everything outside them fades.
- **`widen`:** for a run, the band as a whole widens (its outer edges move out), not each column over its neighbor. `outline` rails go along the band's outer edges.
- **A hovered or pinned cell on top:** its cross shows over the picks. Within the picked rows or columns, the hovered cell's own row and column still stand out from the other picked ones. The exact treatment is up to you.
- **Letting go:** Escape, the dock's ×, or a tap or click off the chart (the existing outside-dismiss rule, `data-pltly-keep-pin` included) lets the picks go, the same way a pinned cell goes.

## API

The app needs the picks controlled, the way `pinnedCell` is. `/days` keeps them by date and year, and maps them to new columns when the rows line up on another day or the cells become weeks.

```ts
/** Rows / columns of a heatmap trace picked out: indices into z (rows: z's first index, columns: its second). Passing
 *  either (null included) makes the picks controlled; every change asks via `onPicksChange`. */
picks?: { trace: number, rows: readonly number[], cols: readonly number[] } | null
onPicksChange?: (picks: { trace: number, rows: readonly number[], cols: readonly number[] } | null) => void
```

`onCellsChange` (or a sibling) should also report the hovered row from the y labels, and the hovered column from the line. `/days` draws the hovered or pinned row's year on its strip from `onCellsChange` today, and wants the same when a year's label is hovered.

Names and shapes are up to you: ranges vs. index lists, `picks` vs. `selection`, one callback vs. two. The constraints are that the picks are controllable and that every pick and release asks via the callback.

## Tests the crashes side will add

- **Desktop:**
  - Click a year's band: its row stays, faded around, after the mouse leaves.
  - Drag from 2010's band to 2015's: six rows picked.
  - Click on the line under the grid: its column stays.
  - Drag along the line: a run of columns picked, and x is not zoomed.
  - Escape lets them go.
- **Pixel 7:**
  - Tap a year: picked. A swipe on the years scrolls the page (the current e2e).
  - Long-press and drag along the line: a run of columns picked.
  - A tap off the chart lets the picks go.

## Done

Implemented in pltly (SVG backend), as specced, with these choices:

- **API** (`<SvgBackend>` and `<SvgPlot>`):
  - `picks?: HeatmapPicks | null` + `onPicksChange?: (picks: HeatmapPicks | null) => void`. `HeatmapPicks` is `{ trace, rows, cols }`: z indices, sorted, each once. `null` means none: a pick that leaves no rows and no columns asks for `null`.
  - Passing `picks` (`null` included) makes them controlled. Every pick and release asks via `onPicksChange`. Without `onPicksChange`, the app's picks are read-only.
  - Without `picks`, the chart keeps its own, and `onPicksChange` follows them.
  - `onBandHover?: (band: HeatmapBand | null) => void`, a sibling of `onCellsChange`. `HeatmapBand` is `{ trace, part: 'row' | 'column', index }`. It reports a row's band of the y labels hovered by a mouse, and the column at a hovered point of the line's panel.
  - `pltly/svg` exports the types, plus `pickWith`, `samePicks`, `sameBand` and `normalPicks`.
- **Which heatmaps:** those with `hovercross` (and cells, not `zsmooth`). Rows can be picked if it shows rows, columns if it shows columns. `clickmode: 'none'` turns picking off.
- **Where:**
  - A row's band runs from the paper's edge to the y axis's line, on its side, at the row's height. Unlabeled rows have one too.
  - Columns come from any other panel on the heatmap's x axis that has a scatter trace.
- **Mouse:**
  - A plain click picks the band alone, among that part's picks. A click on a picked one lets just that one go.
  - Cmd / Ctrl-click adds or takes out one. Shift-click picks the run from the last band clicked, tapped, or that a run began at.
  - A drag picks the run it covers; Cmd / Ctrl-drag adds the run.
  - On the line's panel a drag doesn't zoom (`usePan`'s `skip`). A box on the cells still zooms.
- **Touch:**
  - A tap on a row's band adds or takes it out: touch has no modifiers, so a tap toggles.
  - A tap on the line stays the line's: the dock pins its point, as before.
  - A long press, then a drag, adds the run, on the years or the line. The page doesn't scroll under it, and the lift is no tap or click.
  - A swipe on the years scrolls the page.
- **How they look:**
  - Their union shows and the rest is veiled. A run widens as a whole, its rails along its outer edges, and carries down the line's panel as one band. This is `crossBands`, which now draws a cell's cross too, as one row and one column.
  - A hovered or pinned cell's cross, or a hovered row band's, shows over the picks without a veil of its own. Its row's and column's cells are drawn even with neither `widen` nor `brighten`, so they stand out within the picks.
- **Letting go:** Escape, a tap or click off the chart (the outside-dismiss rule), or the dock's ×.
- **Behaviour change:** a tap or click on the years now keeps a pinned cell. The years pick rows there (`.pltly-pick` is a chart control in `tapsChart`). Before, it unpinned (`23baf48`). The chart's other margins still unpin.
- **Tests:**
  - `e2e/heatmap-picks.spec.ts`: the demo's `heatmap-picks`, with a mouse and on a Pixel 7. Also the chart's own picks on `heatmap-dock-line`.
  - `src/svg/picks.test.ts`.
