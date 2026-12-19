# Legend drag-reorder swallows legend clicks

Status: requested (2026-12-17) from the path session (`~/c/hccs/path/www`), which is adding drag-to-reorder legends (`onTraceReorder`) to its hourly plot (`src/HourlyPlot.tsx`, per path's `specs/plot-modes.md`).

## Bug

With `onTraceReorder` set, a plain click on a legend item does nothing: it doesn't pin or solo, and `plotly_legendclick` never fires.

Repro (path, hourly plot, `http://m3:8858/?p=hourly`): log `pointerdown`/`mousedown`/`pointerup`/`mouseup`/`click` on the plot container in the capture phase, then click a legend item. Only `pointerdown`, `pointerup` and `click` fire, with no `mousedown` or `mouseup`. Without `onTraceReorder` the same click pins the trace, and path's pin e2e tests (`e2e/legend-interaction.spec.ts`, "plot3 pin → plot1 also bolds that station", "plot3 pin → Exit toggle → pin persists") pass.

## Root cause

`useLegendDragReorder`'s `onPointerDown` calls `startEvent.preventDefault()`. Per the Pointer Events spec, canceling `pointerdown` suppresses the compatibility mouse events (`mousedown`, `mousemove`, `mouseup`) until `pointerup`. Only `click` survives. Plotly's legend toggles use `dragElement.init`, which binds `element.onmousedown` (`src/components/dragelement/index.js`), so Plotly never sees the press, and `clickFn` → `clickOrDoubleClick` → `plotly_legendclick` never runs.

## Fix

Drop the `preventDefault()` on `pointerdown`. The other jobs it might be doing are already handled:

- **Text selection / native drag:** Plotly's `dragElement` `onStart` already calls `preventDefault()` on the `mousedown`.
- **A drag mustn't also click:** once the pointer moves past `MINDRAG`, `dragElement` sets `gd._dragged` and skips `clickFn` on `mouseup`. The hook's `isDragging()` guard in `Plot.tsx`'s legend-click handlers stays as a second check: it's cleared on a `setTimeout(0)` after `pointerup`, and `mouseup` follows `pointerup` in the same task.
- **Touch:** `dragElement` listens for `touchstart` separately. If dragging a legend item on touch scrolls the page, the fix is `touch-action: none` on `.legend .traces` (in the injected style), not `preventDefault` on `pointerdown`.

## Tests

An e2e test in `e2e/`, on a demo plot with `onTraceReorder` set:

1. Clicking a legend item fires `plotly_legendclick` and pins or solos the trace, as it does without `onTraceReorder`.
2. Dragging a legend item past another reports the new order via `onTraceReorder` and doesn't click either item. The item under the pointer at release stays unpinned, and so does the dragged one.

Verify test 1 fails before the fix (TFFP).

## Consumer

path will pass `onTraceReorder` to its hourly plot once a pltly build with this fix is available (`pds gh pltly` / `pds gl pltly`). Until then, path's hourly legend order is set via `?ho=` only.
