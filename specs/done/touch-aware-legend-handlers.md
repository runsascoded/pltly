# Touch-aware legend event handlers

## Problem

Custom legends using `useTraceHighlight` need three event handlers per item: `onMouseEnter` (hover), `onMouseLeave` (unhover), `onClick` (pin/unpin). On touch devices (iPad, phone), `onMouseEnter` fires on tap before `onClick`, creating a three-tap cycle:

1. Tap → `onMouseEnter` → hover/highlight (but user expected pin)
2. Tap → `onClick` → pin
3. Tap → `onClick` → unpin

Expected touch behavior: tap to pin, tap to unpin (two taps, no hover-only state).

## Fix

Add a `useTraceHighlightHandlers` hook (or similar) that returns touch-aware event handlers:

```ts
function useTraceHighlightHandlers(
  highlight: UseTraceHighlightReturn,
  label: string,
): {
  onMouseEnter: () => void
  onMouseLeave: () => void
  onClick: () => void
}
```

Uses `matchMedia('(hover: hover)')` to detect pointer capability:
- **Has hover** (desktop mouse, iPad trackpad): `onMouseEnter`/`onMouseLeave` set hover state normally
- **No hover** (touch): `onMouseEnter`/`onMouseLeave` are no-ops; `onClick` handles pin/unpin directly

On unpin (`pinnedTrace === label`), also clear hover to prevent stale highlight.

## Why in pltly

Every app using `useTraceHighlight` with a custom legend needs this same pattern. Currently hudson-transit has a local `legendHandlers()` helper; this should be in pltly so other apps get it for free.

## API options

Option A: standalone hook
```ts
const handlers = useTraceHighlightHandlers(highlight, label)
<div {...handlers}>...</div>
```

Option B: method on the return value
```ts
const highlight = useTraceHighlight(labels)
<div {...highlight.handlers(label)}>...</div>
```

Option B is more ergonomic — no extra import, discoverable from the highlight object.
