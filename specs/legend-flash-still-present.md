# Legend hover flash still present despite debounce

## Status

The 16ms debounce in `useLegendHover` is loaded and active, but the visual
flash when moving between legend items persists on `/bt`.

## Analysis

- `useLegendHover` mouseout handler correctly debounces `setHoverTrace(null)` by 16ms
- Legend items overlap (no CSS gap between them), so the debounce should work
- But the flash is still visible

## Likely cause

`usePinnedLegend` wraps `useTraceLegend` which wraps `useLegendHover`. The
chain is:

1. `hoverTrace` changes in `useLegendHover` (debounced)
2. `hoveredItem` in `useTraceLegend` derives from `hoverTrace` synchronously
3. `effectiveLegend` in `usePinnedLegend` recomputes via `useMemo`
4. `applyPinnedStyling` DOM manipulation runs after Plotly's `afterplot`

The flash might be from step 3→4: the `useMemo` triggers a React re-render
that passes new `isFaded` callbacks to `useMemo` in BridgeTunnel.tsx, which
recomputes trace data (opacity changes), which triggers `Plotly.react`,
which re-renders the legend items, overwriting the `applyPinnedStyling`
DOM writes.

The debounce prevents `hoverTrace` from going null, but `hoveredItem`
changes to a DIFFERENT item (from LI-A to LI-B) — which is NOT debounced,
it's an immediate state transition. The flash might be from the A→B
transition, not A→null→B.

## Possible fix

The `applyPinnedStyling` approach of direct DOM manipulation is fragile
because Plotly.react overwrites it. Consider:
- Using Plotly's own `legendtext` font styling via the trace data
  (e.g. `marker.font.weight` or similar — may not exist)
- Or: apply styling in the `afterplot` callback more aggressively,
  using `MutationObserver` to re-apply if Plotly overwrites

## Also

Bold-on-pin: `applyPinnedStyling` IS in the code but may not be called
when the pin state changes without a Plotly re-render. The pin click
handler updates `pinnedRef` (a ref, not state), which doesn't trigger
React re-render → no `Plotly.react` → no `afterplot` → no styling call.
