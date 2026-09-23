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

## As implemented

The fix landed as proposed, with two changes:
- **`onDown` listens in the capture phase, and `down` is cleared on every up.** In the bubble phase, a `stopPropagation` on `mousedown`/`touchstart` (e.g. plotly's drag cover) would leave `down` holding the start of an earlier gesture, so the distance check would compare against the wrong point. If `down` is null, the handler falls back to the old behavior (dismiss).
- `TAP_MOVE_THRESHOLD`, `Point` and `pointOf` are module-level in `Plot.tsx`, not re-created per effect.

Sibling handlers, audited and left unchanged:
- `usePinnedLegend.onContainerClick` (`src/react/usePinnedLegend.ts`, React `onClick`): browsers don't fire `click` after a touch that scrolled, so it's already safe.
- `usePlotlyHoverDismiss` (`mouseup`/`touchend`): initially left unchanged, which was a miss. It bailed on any `touchend` over the plot's drag layer (`.nsewdrag`), and on touch, plotly draws a hover at a drag's release point, so a tap-drag across the plot left the hover box + spikeline dangling (reported from path). Fixed in a follow-up: the same movement threshold (now shared in `src/react/tap.ts`) makes a drag clear the hover even on `.nsewdrag`, and a genuine tap keeps its tooltip. Plotly's hover lands *after* our `touchend` handler (it's throttled by `HOVERMINTIME`, 50ms), so the handler clears again after `HOVER_SETTLE_MS` (100ms). Negative control: without that second clear, the drag test fails 10/10. Covered by `e2e/scroll-hover-dismiss.spec.ts`.
- customHover outside-`touchstart` dismiss (`Plot.tsx`): it dismisses at the *start* of a scroll outside the plot, so no end-of-gesture threshold can apply. It's also transient hover state, not a pin. If path's users find that a tapped hover box vanishing on scroll is annoying, handle it as a follow-up.

## Test (TFFP)

`e2e/scroll-solo-dismiss.spec.ts` (Playwright, `hasTouch: true`). There's no jsdom in the repo, and `<Plot>` needs real layout anyway. Each test solos B in the `default-fade` fixture (legend click), then asserts the A/B/C trace opacities (`[0.3, 1, 0.3]` means soloed, `[1, 1, 1]` means dismissed):
1. Synthetic `touchstart` (100,100) → `touchmove`/`touchend` (100,120) on `document.body`: **solo kept**. This test failed before the fix.
2. `touchstart` (100,100) → `touchend` (102,101): **solo cleared** (a real tap).
3. Mouse click on empty space: **solo cleared** (regression guard).

## Downstream

After fix + republish (npm-dist / gitlab tarball), bump the `pltly` dep in `hccs/path` (`www/package.json`), and in `ctbk` / `crashes` to pick it up. Verify on a real touch device or DTM: soloed trace survives a scroll, still dismisses on a real empty-space tap.
