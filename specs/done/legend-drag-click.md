# Legend drag-reorder swallows legend clicks

Status: done (2026-12-19). Requested (2026-12-17) from the path session (`~/c/hccs/path/www`), which is adding drag-to-reorder legends (`onTraceReorder`) to its hourly plot (`src/HourlyPlot.tsx`, per path's `specs/plot-modes.md`).

## Bug

With `onTraceReorder` set, a plain click on a legend item does nothing: it doesn't pin or solo, and `plotly_legendclick` never fires.

Repro (path, hourly plot, `http://m3:8858/?p=hourly`): log `pointerdown`/`mousedown`/`pointerup`/`mouseup`/`click` on the plot container in the capture phase, then click a legend item. Only `pointerdown`, `pointerup` and `click` fire, with no `mousedown` or `mouseup`. Without `onTraceReorder` the same click pins the trace, and path's pin e2e tests (`e2e/legend-interaction.spec.ts`, "plot3 pin → plot1 also bolds that station", "plot3 pin → Exit toggle → pin persists") pass.

## Root cause

`useLegendDragReorder`'s `onPointerDown` called `startEvent.preventDefault()`. Per the Pointer Events spec, canceling `pointerdown` suppresses the compatibility mouse events (`mousedown`, `mousemove`, `mouseup`) until `pointerup`. Only `click` survives. Plotly's legend toggles (`setupTraceToggle` in `src/components/legend/draw`, same in stock 2.35.3 and the 3.3.1 fork) listen for `mousedown` / `mouseup`, so `clickOrDoubleClick` → `plotly_legendclick` never ran.

The same hook also ignored `pointercancel`. A touch swipe that started on a legend item became a page scroll, the browser sent `pointercancel` and no `pointerup`, and the drag never ended: the item stayed dimmed, and the ghost, drop indicator and document listeners stayed behind. Touch reordering never worked.

## Fix

All in `src/react/useLegendDragReorder.ts`:

- **Clicks:** `pointerdown` isn't canceled any more.
- **A drag mustn't also click:** the `isDragging()` guard in `Plot.tsx`'s legend-click handlers is what prevents it. Plotly doesn't: legend toggles aren't `dragElement`s, so `gd._dragged` is never set for them (the original version of this spec assumed it was). In Chrome the ghost's cloned toggle (`pointer-events="all"`) also happens to swallow the `mouseup`; the guard was checked with that clone made inert.
- **A drag starts after 5px in any direction.** It used to count only movement along the legend, so wandering off an item and back counted as a click.
- **No visual side effects on a click:** the ghost, indicator and dimming are created when the drag starts, not on `pointerdown`. The item's previous inline opacity is restored (plotly sets it on `legendonly` items).
- **Touch:** a swipe along the legend reorders, and one across it scrolls the page. The first `touchmove` decides, and is canceled only if it's a reorder. `touch-action` on `.legend .traces` can't do this: Chrome ignores it on elements inside an `<svg>` (on the root `<svg>` it works, but would restrict the whole plot).
- **`pointercancel`** ends the gesture without reordering.
- **Text selection** needed nothing: plotly's container is `user-select: none`.

## Tests

`e2e/legend-drag-click.spec.ts`, on the `drag-reorder` demo plot: click pins; drag reorders without pinning either item; a pin works after a reorder; dragging across the page selects no text; and for touch, tap pins, a sideways swipe reorders, and a vertical swipe scrolls the page and leaves no drag state behind. Five of the seven failed before the fix. They pass on stock 2.35.3 and on path's fork build (3.3.1, `217af44`).

## Consumer

path can pass `onTraceReorder` to its hourly plot once it's on a pltly build with this fix (`pds gl pltly`). Until then, path's hourly legend order is set via `?ho=` only.
