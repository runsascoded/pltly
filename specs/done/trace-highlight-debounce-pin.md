# `useTraceHighlight`: remove debounce + add pin support

## Context

Consumer: hudson-transit `UnifiedChart` + `LogoLegend` (custom legend for Plotly charts with agency logos, y-aligned to data points).

## 1. Remove 100ms debounce from `useTraceHighlight`

### Problem

Commit `9e32e99` removed debounce from `useLegendHover` because the plotly.js fork made hit targets flush — no gaps between legend items means no flicker on mousemove between items. But `useTraceHighlight` still has its own independent 100ms debounce on `setHoverTrace` (line 39 of `useTraceHighlight.ts`):

```ts
if (name === null) {
  debounceRef.current = setTimeout(() => setHoverTraceRaw(null), 100)
}
```

This is the same problem that was already fixed in `useLegendHover` — the debounce adds perceptible lag on mouseout.

### Fix

Remove the debounce, set state immediately:

```ts
const setHoverTrace = useCallback((name: string | null) => {
  setHoverTraceRaw(name)
}, [])
```

Remove `debounceRef` and its cleanup `useEffect`.

Custom legends with gaps between items should fix the gaps (flush layout), not rely on debounce. This is consistent with pltly's direction per `9e32e99`.

## 2. Add click-to-pin support

### Problem

`useTraceHighlight` currently supports:
- **Hover** → transient highlight (fade others)
- **Click** → toggle solo (show only that trace; click again to show all)

`usePinnedLegend` adds a useful UX pattern: **click to pin** (persistent highlight that survives mouseout), click again or click empty space to unpin. But `usePinnedLegend` only works with Plotly's built-in legend DOM — it attaches to `.legend .traces` SVG elements. Custom legends (like LogoLegend) can't use it.

### Fix

Add pin state to `useTraceHighlight`. The API addition:

```ts
export interface UseTraceHighlightReturn {
  // ... existing ...
  activeTrace: string | null
  soloTrace: string | null
  setHoverTrace: (name: string | null) => void
  toggleSolo: (name: string) => void
  resetSolo: () => void
  fadeTraces: (data: Data[]) => Data[]

  // New:
  /** Currently pinned trace (null = no pin) */
  pinnedTrace: string | null
  /** Whether any trace is pinned */
  isPinned: boolean
  /** Toggle pin on a trace. Click pinned → unpin. Click other → switch pin. */
  togglePin: (name: string) => void
  /** Clear pin (for "click empty space to unpin") */
  clearPin: () => void
}
```

Behavior:
- **Hover** still highlights transiently (fade others), BUT if a trace is pinned, hover doesn't change the active trace — it only adds a subtle opacity cue (0.7 for hovered-but-not-pinned, vs 0.4 for other faded traces, vs 1.0 for pinned). This matches `usePinnedLegend`'s behavior.
- **`togglePin(name)`**: if `name` is already pinned → unpin (restore all). If different trace pinned → switch pin. If nothing pinned → pin `name`.
- **`clearPin()`**: unpin, restore all. Consumer attaches this to container click (filtered to exclude legend items).
- **`activeTrace`**: pinned trace takes priority over hover. `pinnedTrace ?? hoverTrace ?? null`.
- **`fadeTraces`**: respects pin — when pinned, the pinned trace stays full opacity, hovered trace gets 0.7, others get faded (0.3).

### Interaction with `toggleSolo`

Pin and solo are independent. Pin is a visual highlight; solo actually hides traces. A consumer can use one or both:
- LogoLegend currently uses hover + solo → could switch to hover + pin (more natural for "explore by hovering, lock by clicking")
- Or keep solo for double-click, pin for single-click

For hudson-transit, the plan is to replace `toggleSolo` with `togglePin` on single-click, since pin is the more natural interaction (highlight without hiding).

## Testing

- Unit: `setHoverTrace(null)` takes effect immediately (no 100ms delay)
- Unit: `togglePin` → `activeTrace` is pinned trace; `isPinned` is true
- Unit: hover while pinned → `activeTrace` stays pinned (not hover)
- Unit: `clearPin` → `activeTrace` reverts to hover or null
- Unit: `fadeTraces` with pin → pinned trace opacity 1, others faded

## Consumer migration (hudson-transit)

After this lands in pltly:
1. `LogoLegend`: replace `onClick={() => highlight?.toggleSolo(label)}` with `onClick={() => highlight?.togglePin(label)}`
2. `LogoLegend`: add `onMouseLeave` empty-space handler or add `clearPin` to a container click
3. Remove annotation fading that checks `highlight?.activeTrace` (already works since `activeTrace` now reflects pin)
4. `LogoLegendGrid`: same changes
