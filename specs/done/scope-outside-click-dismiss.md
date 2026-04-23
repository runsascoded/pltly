# Scope outside-click solo-dismiss to the plot container

## Problem

`Plot.tsx` installs a document-level `mouseup`/`touchend` listener (commit `5664172`) that calls `resetSolo()` when the click target isn't a legend item, a trace data point, or an annotation. Current guard:

```ts
const handler = (e: Event) => {
  const target = e.target as Element | null
  if (!target) return
  if (target.closest('.legend .traces')) return
  if (target.closest('.trace')) return
  if (target.closest('.annotation') || annotationClickRef.current) return
  resetSolo()
  userOnResetSolo?.()
}
document.addEventListener('mouseup', handler)
```

This treats *any* click anywhere in the document as "outside" — including clicks on buttons, toggles, dropdowns, or other UI the consumer placed around the plot. Reproduction on path `/`:

1. Click plot3 (HourlyPlot) legend's "Journal Square" to pin it — bold applied, pin shared with plot1.
2. Click the plot3 "Exit" control toggle (MUI ToggleButton, rendered in a sibling DOM subtree).
3. Pin is immediately cleared on both plots — the toggle click was treated as an outside-dismiss.

Users don't expect toggling a plot's *own controls* to unpin. Worse, every button on the page behaves as an unpin trigger.

## Proposed fix

Scope the dismiss listener to the plot container instead of the document. A click that originates inside the `<div ref={ref}>` (the `js-plotly-plot` root) but doesn't hit a trace/legend/annotation should still dismiss — that's the legitimate "clicked the plot's own background" case. A click on anything *outside* the container shouldn't touch pin state.

```ts
useEffect(() => {
  if (disableSoloDismiss) return
  if (disableSoloTrace && !onActiveTraceChange) return
  const container = ref.current
  if (!container) return
  const handler = (e: Event) => {
    const target = e.target as Element | null
    if (!target) return
    if (target.closest('.legend .traces')) return
    if (target.closest('.trace')) return
    if (target.closest('.annotation') || annotationClickRef.current) return
    resetSolo()
    userOnResetSolo?.()
  }
  container.addEventListener('mouseup', handler)
  container.addEventListener('touchend', handler)
  return () => {
    container.removeEventListener('mouseup', handler)
    container.removeEventListener('touchend', handler)
  }
}, [ref, disableSoloTrace, disableSoloDismiss, onActiveTraceChange, resetSolo, userOnResetSolo])
```

Container-scoped listeners still fire for:
- Click on the plot background (empty area between traces) → dismiss ✓
- Click on a trace data point → skipped by `.trace` guard ✓
- Click on a legend item → skipped by `.legend .traces` guard + handled by `plotly_legendclick` ✓

And no longer fire for:
- Click on a consumer-rendered control toggle → pin persists ✓
- Click anywhere else on the page → pin persists ✓

## Alternative if document-scope is intentional

If someone deliberately wants document-scope (e.g. "clicking anywhere off the plot clears brushing"), it could be exposed as an option:

```ts
soloDismissScope?: 'plot' | 'document'   // default 'plot'
```

Not needed for the current behavior though — consumer apps that want that can add their own document listener.

## Implementation

Applied the proposed fix in `src/react/Plot.tsx`: switched the
`mouseup`/`touchend` listeners from `document` to the plot's `ref.current`
container, with `ref` added to the effect deps so the listener re-binds
when the container appears (it may be `null` on the first effect run).
The internal target guards (`.legend .traces`, `.trace`, `.annotation` +
`annotationClickRef`) are unchanged — clicks on the plot's own background
still dismiss.

## Test plan

- Render `<Plot>` with legend, pin a trace via legend click.
- Click a DOM element outside the plot container (`document.body`, a sibling `<button>`, etc.) → pin persists.
- Click on the plot's background (in-between-traces area of the `.js-plotly-plot` root) → pin dismisses.
- Click a trace data point → pin persists (existing `.trace` guard).

## Downstream

Consumer `~/c/hccs/path/www/src/HourlyPlot.tsx` controls (Entry/Exit, By Station/By Day Type, Solo/Highlight, dropdowns) are all outside `.js-plotly-plot` — the fix makes them safe to click without losing the cross-plot pin.
