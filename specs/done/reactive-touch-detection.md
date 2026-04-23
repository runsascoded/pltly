# Reactive touch-device detection

## Problem

`isTouchDevice()` in `src/mobile/touch.ts` reads `window.matchMedia('(hover: hover)').matches` at call time, and the callers (`autoMobileLayout`, `autoMobileConfig` in `src/react/Plot.tsx:315,329`) invoke it inside a `useMemo` whose deps don't include the media-query match state. So the touch/hover classification is captured once at mount and never re-evaluates.

### Observed symptom

Toggling Chrome DevTools' mobile-mode on/off doesn't update the plot's mobile-safe overrides until a hard refresh. Specifically:
- `dragmode: false` stays sticky
- `xaxis.fixedrange` / `yaxis.fixedrange` stay sticky (once applied, never removed)
- `scrollZoom`, `displayModeBar`, `doubleClick` config overrides likewise

### Recent mitigation (still a gap)

Commit `302e952` fixed the *visible* part of this: shallow `Object.assign` between `themedLayout` and `autoMobileLayout` used to clobber the themed `xaxis`/`yaxis` (wiping `gridcolor`/`linecolor`/`zerolinecolor`), which showed up as "white-ish" gridlines under mobile UA. Axes now deep-merge. But the underlying non-reactivity of `isTouchDevice()` still means touch-specific props don't follow a DevTools toggle — just that the visual worst-case (wrong colors) is gone.

## Proposed fix

Add a tiny React hook, e.g. `useMatchMedia(query: string): boolean`, and use it inside `Plot` to drive a re-render when `(hover: hover)` flips:

```ts
// src/react/useMatchMedia.ts
import { useEffect, useState } from 'react'

export function useMatchMedia(query: string): boolean {
  const [matches, setMatches] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia(query).matches
  )
  useEffect(() => {
    if (typeof window === 'undefined') return
    const mql = window.matchMedia(query)
    const on = () => setMatches(mql.matches)
    mql.addEventListener('change', on)
    return () => mql.removeEventListener('change', on)
  }, [query])
  return matches
}
```

Then in `Plot.tsx`:

```ts
const hasHover = useMatchMedia('(hover: hover)')
const isTouch = !hasHover
...
const mergedLayout = useMemo(() => {
  ...
  if (!disableMobileFix && isTouch) /* apply mobile layout */
}, [..., isTouch])
const mergedConfig = useMemo(() => {
  ...
}, [..., isTouch])
```

`isTouchDevice()` (non-hook helper in `src/mobile/touch.ts`) can stay — it's exported and may be used by non-React consumers — but Plot.tsx switches to the hook.

## Implementation

- Added `src/react/useMatchMedia.ts` (matches the spec sketch; also calls
  `setMatches(mql.matches)` once inside the effect to pick up post-SSR
  hydration mismatches).
- `autoMobileLayout(isTouch?)` and `autoMobileConfig(isTouch?)` now take an
  optional `isTouch` argument that defaults to `isTouchDevice()`. Non-React
  consumers keep their one-shot behavior; React callers pass the hook value
  for live reactivity.
- `Plot.tsx`: added `const isTouch = !useMatchMedia('(hover: hover)')` next
  to the other top-level hooks (before any returns), passed it to
  `autoMobileLayout(isTouch)` / `autoMobileConfig(isTouch)`, and added
  `isTouch` to the `mergedLayout`/`mergedConfig` `useMemo` deps so a
  DevTools mobile-mode toggle re-derives both.

## Tests

The spec's test plan (Playwright + JSDOM hook test) needs React testing
infra (`@testing-library/react`, JSDOM env in vitest) that this repo
doesn't currently set up. Skipped here. Existing 173 tests still pass;
manual browser verification (DevTools mobile-mode toggle) deferred to
the consuming app where the bug was observed.

## Symmetric path-side change

The consumer project at `~/c/hccs/path/www/src/plot-utils.tsx` hit the same class of bug with its own `narrow = window.innerWidth < 600` check. Fixed in that repo with a `useNarrow()` hook subscribing to `resize`. Pattern is the same here — media-query listener in a hook — worth matching.

## Test plan

1. Playwright at 1376×812 with `hasTouch: false` → expect `_fullLayout.dragmode !== false`
2. Same page, re-emit matchMedia change (or launch a second context with `hasTouch: true`) → expect `_fullLayout.dragmode === false` without a full reload
3. Unit: `useMatchMedia` returns current value on mount; flips `matches` when `mql.dispatchEvent(new Event('change'))` fires
4. Rules-of-hooks: `useMatchMedia` called unconditionally at top of `Plot`, before any early returns (check existing `Plot.tsx` for hooks-before-return ordering — the media hook must live with the other top-level hooks, not inside the `mergedLayout`/`mergedConfig` useMemos).
