# Mobile scroll ends the solo/pin (touchend treated as an outside-tap)

## Symptom (reported from `hccs/path`, RidesPlot on mobile)

With a station soloed/pinned ("WTC only"), **scrolling the page on a touch device deselects it** — resets to all stations. The scroll is being read as an "empty-space tap → dismiss solo."

## Root cause

`src/react/Plot.tsx`, the "Outside-click dismiss" effect (~L814–846):

```ts
const handler = (e: Event) => {
  const target = e.target as Element | null
  if (!target) return
  if (target.closest('.legend .traces')) return
  if (target.closest('.trace')) return
  if (target.closest('.annotation') || annotationClickRef.current) return
  if (target.closest('[data-pltly-keep-pin]')) return
  resetSolo()
  userOnResetSolo?.()
}
document.addEventListener('mouseup', handler)
document.addEventListener('touchend', handler)   // ← fires at the end of a scroll
```

It binds `touchend` (and `mouseup`) and dismisses on *any* such event outside the excluded selectors. A scroll gesture is `touchstart → touchmove* → touchend`; the terminating `touchend` lands on whatever is under the finger (usually empty plot/page space), so it dismisses. There is **no tap-vs-scroll discrimination** — a drag/scroll and a tap are treated identically.

The same effect drives every consumer's solo/pin dismissal (path RidesPlot, ctbk, crashes, BridgeTunnel), so the fix is here, once.

## Fix

Only dismiss when the gesture was a genuine **tap** — pointer moved less than a small threshold between down and up. Track the start position on `mousedown`/`touchstart`; in the `mouseup`/`touchend` handler, bail if it moved beyond the threshold.

```ts
const MOVE_THRESHOLD = 10 // px; below this = tap, above = scroll/drag

const pointOf = (e: Event): { x: number; y: number } | null => {
  if (typeof TouchEvent !== 'undefined' && e instanceof TouchEvent) {
    const t = e.changedTouches[0] ?? e.touches[0]
    return t ? { x: t.clientX, y: t.clientY } : null
  }
  const m = e as MouseEvent
  return { x: m.clientX, y: m.clientY }
}

useEffect(() => {
  if (disableSoloDismiss) return
  if (disableSoloTrace && !onActiveTraceChange) return

  let down: { x: number; y: number } | null = null
  const onDown = (e: Event) => { down = pointOf(e) }
  const handler = (e: Event) => {
    const up = pointOf(e)
    // Ignore the tail of a scroll/drag: pointer moved too far to be a tap.
    if (down && up && Math.hypot(up.x - down.x, up.y - down.y) > MOVE_THRESHOLD) return
    const target = e.target as Element | null
    if (!target) return
    if (target.closest('.legend .traces')) return
    if (target.closest('.trace')) return
    if (target.closest('.annotation') || annotationClickRef.current) return
    if (target.closest('[data-pltly-keep-pin]')) return
    resetSolo()
    userOnResetSolo?.()
  }
  document.addEventListener('mousedown', onDown)
  document.addEventListener('touchstart', onDown, { passive: true })
  document.addEventListener('mouseup', handler)
  document.addEventListener('touchend', handler)
  return () => {
    document.removeEventListener('mousedown', onDown)
    document.removeEventListener('touchstart', onDown)
    document.removeEventListener('mouseup', handler)
    document.removeEventListener('touchend', handler)
  }
}, [disableSoloTrace, disableSoloDismiss, onActiveTraceChange, resetSolo, userOnResetSolo])
```

Notes:
- `touchend` exposes the point via `changedTouches`, not `touches` (which is empty at end) — `pointOf` handles both.
- Applying the guard to `mouseup` too fixes the desktop analogue (drag-select / accidental drag off a control shouldn't dismiss); harmless for genuine clicks.
- There is a sibling handler in `usePinnedLegend.onContainerClick` (`src/react/usePinnedLegend.ts:343`, a React `onClick`) that also unpins on empty-space click. It's a `click` (not `touchend`) so it's less scroll-prone, but audit it for the same class of issue and apply the same threshold guard if any consumer wires it on touch.

## Test (TFFP)

jsdom test on the dismiss effect (or a thin harness around it):
1. Solo a trace. Dispatch `touchstart` at (100,100) then `touchend` at (100,120) on `document.body` → **assert solo unchanged** (scroll, moved 20px > threshold).
2. Solo a trace. `touchstart` (100,100) → `touchend` (102,101) → **assert solo cleared** (genuine tap, moved <10px).
3. Existing `mouseup`-tap dismiss still fires (regression guard).

## Downstream

After fix + republish (npm-dist / gitlab tarball), bump the `pltly` dep in `hccs/path` (`www/package.json`), and in `ctbk` / `crashes` to pick it up. Verify on a real touch device or DTM: soloed trace survives a scroll, still dismisses on a real empty-space tap.
