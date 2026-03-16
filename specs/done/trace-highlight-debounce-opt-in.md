# `useTraceHighlight`: opt-in mouseout debounce

## Problem

The debounce was fully removed from `useTraceHighlight` in `b85d094` because flush legend hit targets made it unnecessary for Plotly's built-in legend. But custom legends (like hudson-transit's `LogoLegend`) may have gaps between items — y-aligned to data points, not flush. Moving between items causes a brief `null` hover state, producing visible flicker.

## Fix

Add an optional `debounceMs` parameter to `useTraceHighlight`:

```ts
export function useTraceHighlight(
  traceNames: string[],
  opts?: { debounceMs?: number },
): UseTraceHighlightReturn
```

Default: `0` (no debounce, matching current behavior). When set, only debounce the `null` (mouseout) case — mouseenter should still be immediate, same as the old behavior.

Hudson-transit will use `useTraceHighlight(labels, { debounceMs: 50 })`.
