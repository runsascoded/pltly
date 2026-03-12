# Touch-aware hover interactions

## Problem

`useCustomHover` works well on desktop (mouse hover/unhover drives tooltip state), but fails on touch devices. On touch, Plotly fires events in this order:

1. `plotly_hover` (finger down, before click resolves)
2. `plotly_click` (tap registered)
3. `plotly_unhover` (finger lift)

This creates an unresolvable race for "tap to show tooltip" interactions:
- If `plotly_hover` sets the tooltip, `plotly_unhover` immediately clears it on finger lift
- If you suppress `plotly_unhover`, the tooltip never dismisses
- If you try to use `plotly_click` to toggle, `plotly_hover` fires first and sets state that `plotly_click` then toggles off

Downstream consumers (e.g. hudson-transit) tried multiple workarounds — timestamp guards, suppressing hover on touch, suppressing both hover and unhover on touch — all produced flickering or missed taps. The fundamental issue is that `useCustomHover` has no concept of touch vs mouse, and `Plot` doesn't wire `plotly_click` at all.

## Desired behavior

On **desktop** (mouse):
- `plotly_hover` → show tooltip at hovered x
- `plotly_unhover` → dismiss tooltip
- Mouse-driven, continuous tracking, works great today

On **touch**:
- `plotly_hover` / `plotly_unhover` → **ignored**
- `plotly_click` (tap) → show tooltip at tapped x
- Tap same x again → dismiss
- Tap different x → move tooltip to new x
- Tap outside plot area → dismiss

This "tap-to-toggle" is the standard pattern for chart tooltips on mobile (used by Google Charts, Highcharts, Chart.js, etc.). It should be the default behavior, not something each consumer has to wire up.

## API design

### Option 1: Extend `useCustomHover` (recommended)

Add a `touch` option to `useCustomHover` that controls touch behavior:

```ts
export interface UseCustomHoverOptions {
  data: Data[]
  groupKey?: (trace: Data, traceIndex: number) => string
  pickRepresentative?: (points: HoverPoint[]) => HoverPoint
  unhoverDelay?: number
  /** Touch interaction mode. Default: 'tap-toggle'.
   *  - 'tap-toggle': tap shows tooltip, tap same x dismisses, tap different x moves
   *  - false: no touch handling (hover-only, desktop behavior) */
  touch?: 'tap-toggle' | false
}
```

The hook's return type adds a click handler:

```ts
export interface UseCustomHoverReturn extends CustomHoverState {
  handleHover: (event: any) => void
  handleUnhover: () => void
  /** Call from plotly_click. On touch, this drives tooltip state.
   *  On desktop, this is a no-op (or optional click-to-pin). */
  handleClick: (event: any) => void
  /** Call on container mouse-leave or outside-tap to dismiss */
  dismiss: () => void
}
```

### Touch detection

Use a simple heuristic inside the hook:

```ts
const isTouchRef = useRef(false)

// Set on first touch event, never unset (hybrid devices: once touch is used, stay in touch mode)
useEffect(() => {
  const onTouch = () => { isTouchRef.current = true }
  window.addEventListener('touchstart', onTouch, { passive: true, once: true })
  return () => window.removeEventListener('touchstart', onTouch)
}, [])
```

This avoids needing the consumer to pass `isMobile` or detect touch themselves.

### Event flow (touch mode)

When `isTouchRef.current === true`:

```
plotly_hover  → handleHover  → no-op (return early)
plotly_click  → handleClick  → process points, update state
plotly_unhover → handleUnhover → no-op (return early)
```

`handleClick` logic:
```ts
const handleClick = useCallback((event: any) => {
  if (!isTouchRef.current && touch !== false) return // desktop: no-op
  // (or on desktop, could implement click-to-pin if desired)

  const points = event.points ?? []
  if (points.length === 0) return

  const clickedX = points[0].x

  // Toggle: if already showing this x, dismiss
  if (state.isActive && state.x === clickedX) {
    setState({ groups: [], x: null, position: null, isActive: false })
    return
  }

  // Otherwise, show tooltip at clicked x (same grouping logic as handleHover)
  // ... build groups, compute position ...
  setState({ groups, x: clickedX, position, isActive: true })
}, [data, groupKey, pickRepresentative, touch])
```

### `Plot` integration

Wire `plotly_click` when `customHover` is provided:

```ts
// In bindEvents:
if (customHover) {
  el.on?.('plotly_hover', customHover.handleHover)
  el.on?.('plotly_unhover', customHover.handleUnhover)
  el.on?.('plotly_click', customHover.handleClick)
}
```

Also: the `Plot` container's `onMouseLeave` (already used for hover dismiss) should call `customHover.dismiss` to handle the "mouse leaves plot" case.

### Outside-tap dismiss

On touch, tapping outside the plot should dismiss the tooltip. This can be handled by:

```ts
useEffect(() => {
  if (!state.isActive || !isTouchRef.current) return
  const handler = (e: TouchEvent) => {
    const plotEl = /* ref to plot container */
    if (!plotEl?.contains(e.target as Node)) {
      setState({ groups: [], x: null, position: null, isActive: false })
    }
  }
  document.addEventListener('touchstart', handler, { passive: true })
  return () => document.removeEventListener('touchstart', handler)
}, [state.isActive])
```

This requires `useCustomHover` to accept a ref to the plot container. Currently, `Plot` owns the ref internally. Two options:

**A.** `useCustomHover` accepts an optional `containerRef` for outside-tap detection. When using the `customHover` prop on `Plot`, `Plot` could pass its ref internally (via a small API addition — e.g. `customHover.setContainerRef`).

**B.** `Plot` handles outside-tap dismiss itself when `customHover` is provided, calling `customHover.dismiss` on outside touch.

Option B is cleaner — keeps the hook simpler and `Plot` already has the ref.

## Consumer usage (after this change)

```tsx
// hudson-transit UnifiedChart.tsx — clean version

const hover = useCustomHover({
  data: traces,
  // touch: 'tap-toggle' is default, no need to specify
})

// ...

<Plot
  data={traces}
  customHover={hover}
  // That's it. No manual event wiring needed.
/>

{hover.isActive && hover.x != null && (
  <HoverBox hover={hover}>
    {/* render tooltip content */}
  </HoverBox>
)}
```

No `onHover`/`onUnhover`/`onClick` props on `Plot` needed. The `customHover` prop is the single integration point.

## Implementation

### Files to change

| File | Change |
|------|--------|
| `src/react/useCustomHover.ts` | Add `touch` option, `handleClick`, `dismiss`, touch detection, outside-tap suppression of hover/unhover |
| `src/react/Plot.tsx` | Wire `plotly_click` when `customHover` provided; call `dismiss` on outside touch; pass container ref |

### No new files needed

The existing `useCustomHover` and `Plot` just need to be extended. No new hooks or components.

## Verification

1. `pnpm run build` — clean
2. Desktop: hover shows tooltip, unhover dismisses (unchanged behavior)
3. Touch/mobile: tap shows tooltip at x, tap same x dismisses, tap different x moves, tap outside dismisses
4. No flickering or races on rapid taps
5. Hybrid devices (laptop with touchscreen): first touch switches to touch mode permanently for that session

## Non-goals

- **Long-press**: Not a common chart tooltip pattern; adds complexity. Can be added later if needed.
- **`onHover`/`onUnhover`/`onClick` as separate `Plot` props**: The `customHover` prop already provides a cleaner, composable integration point. Adding three separate event props would duplicate functionality and create ambiguity about which system is active.
- **Click-to-pin on desktop**: Could be added as a `touch: 'tap-toggle'` variant that also works on desktop, but that's a separate concern. Desktop hover-follow is the expected default.
