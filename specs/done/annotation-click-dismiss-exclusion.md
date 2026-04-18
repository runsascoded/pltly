# Exclude `.annotation` from outside-click dismiss

## Problem

pltly's outside-click dismiss handler (`Plot.tsx`, `useEffect` at ~line
422) resets solo/pin state on any document `mouseup` that isn't on a
`.legend .traces` or `.trace` element. Clicks on Plotly annotations
(`.annotation` SVG groups) are NOT excluded — so clicking an in-plot
annotation icon (e.g. a ⚠ data-quality warning with `captureevents:
true`) triggers both `plotly_clickannotation` AND the outside-click
dismiss in the same event loop tick.

The consumer's `onClickAnnotation` handler sets state (e.g. pin an
annotation panel open), but the dismiss handler immediately resets it.
The panel flashes open then closes.

Current workaround in `nj-crashes`:
`setTimeout(() => setPinned(true), 0)` — defers the state change past
the dismiss. Works but is hacky, race-prone, and prevents toggle
behavior (can only pin, not unpin via the same click).

## Fix

Add `.annotation` to the exclusion list in the outside-click handler:

```js
const handler = (e: Event) => {
    const target = e.target as Element | null
    if (!target) return
    if (target.closest('.legend .traces')) return
    if (target.closest('.trace')) return
    if (target.closest('.annotation')) return  // NEW
    resetSolo()
    userOnResetSolo?.()
}
```

This mirrors the existing pattern: legend clicks and trace clicks are
already excluded because they have their own dedicated event handlers
(`plotly_legendclick`, `plotly_click`). Annotation clicks have
`plotly_clickannotation` — same pattern, same exclusion needed.

## After fix

Consumers can use direct state updates in `onClickAnnotation` without
`setTimeout`:

```tsx
onClickAnnotation={() => annOpen.setPinned(!annOpen.pinned)}
```

Toggle works because the dismiss doesn't interfere.

## Also: add `onHoverAnnotation` / `onUnhoverAnnotation` props

plotly.js fork now emits `plotly_hoverannotation` and
`plotly_unhoverannotation` for annotations with `captureevents: true`.
pltly should wire these the same way as `onClickAnnotation`:

```tsx
// In Plot.tsx bindEvents:
if (onHoverAnnotation) bind('plotly_hoverannotation', onHoverAnnotation)
if (onUnhoverAnnotation) bind('plotly_unhoverannotation', onUnhoverAnnotation)
```

Props:
```ts
onHoverAnnotation?: (event: { index: number; annotation: any; fullAnnotation: any }) => void
onUnhoverAnnotation?: (event: { index: number; annotation: any; fullAnnotation: any }) => void
```

Consumer usage (nj-crashes):
```tsx
<PlotWrapper
    onHoverAnnotation={() => annOpen.setHovered(true)}
    onUnhoverAnnotation={() => annOpen.setHovered(false)}
    onClickAnnotation={() => annOpen.setPinned(!annOpen.pinned)}
/>
```

## Test

Click annotation icon → panel opens. Click again → panel closes. Click
elsewhere → panel closes (dismiss still works for non-annotation clicks).
Hover annotation icon → panel opens. Move away → panel closes (unless
pinned).

## Implementation notes

- Added `.annotation` to the outside-click dismiss exclusion list in the
  `useEffect` handler, alongside `.legend .traces` and `.trace`.
- Added `onHoverAnnotation` and `onUnhoverAnnotation` props to `PlotProps`,
  wired via `bind('plotly_hoverannotation', ...)` /
  `bind('plotly_unhoverannotation', ...)` in `bindEvents`.
- Uses the ref-tracked `bind()` helper from the `removeAllListeners` fix,
  so annotation handlers are properly cleaned up on re-bind.
