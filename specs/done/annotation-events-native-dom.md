# Annotation click/hover: handle native DOM wiring internally

## Problem

When `onClickAnnotation` / `onHoverAnnotation` props are provided,
pltly binds `plotly_clickannotation` / `plotly_hoverannotation` via
Plotly's event emitter. But these events **never fire from real user
interactions** because:

1. Plotly renders annotations in a separate SVG with
   `pointer-events: none` — native mouse events never reach the
   annotation elements.
2. Plotly's drag system creates a `dragcover` overlay on mousedown
   that intercepts all subsequent events.
3. Plotly's internal annotation click detection (in `draw.js`) relies
   on the same blocked pointer events.

The `plotly_clickannotation` event only fires when manually `emit`'d,
not from real clicks. This makes the prop effectively broken.

## Current workaround (in nj-crashes)

A 30-line `useEffect` in each consuming component that:
- Uses `MutationObserver` to detect when Plotly renders annotations
- Overrides `pointer-events: all` on annotation `<g>` elements
- Attaches native `mousedown` handlers (not `click`, because
  `mousedown` fires before Plotly's dragcover is created)
- Uses `annOpenRef` (ref) to avoid stale closure issues
- Listens for the subsequent `mouseup` and defers `setPinned` via
  `setTimeout(0)` to run after pltly's outside-click dismiss

This is fragile, duplicated across components, and shouldn't be the
consumer's responsibility.

## Proposed fix

When `onClickAnnotation` or `onHoverAnnotation` is provided, pltly
should internally:

1. **After each `plotly_afterplot`**, find all `g.annotation
   .cursor-pointer` elements in the plot container.
2. **Override `pointer-events: all`** on them (and their parent
   `g.annotation`) so native events reach them.
3. **Attach native DOM handlers**: `mousedown` (for click, before
   dragcover), `mouseenter`/`mouseleave` (for hover).
4. **Call the consumer's callbacks** with the same event shape as
   Plotly's emitter (`{ index, annotation, fullAnnotation }`).
5. **Handle the outside-click dismiss race** internally — either
   by setting the `annotationClickRef` flag (already partially
   implemented) or by deferring the callback past the dismiss.
6. **Clean up** handlers on re-bindand unmount.

This replaces the current `el.on('plotly_clickannotation', ...)` binding
with direct DOM event wiring that actually works.

## API

No API change — `onClickAnnotation`, `onHoverAnnotation`,
`onUnhoverAnnotation` props stay the same. The implementation just
switches from Plotly event emitter to native DOM.

## Benefits

- Consumers don't need MutationObserver, pointer-events overrides,
  refs, or setTimeout hacks
- Works on both desktop (mousedown) and mobile (touchstart)
- Annotation index is determined by matching the clicked element
  against the layout's annotations array

## Implementation notes

- New hook: `useAnnotationEvents` (`src/react/useAnnotationEvents.ts`)
  - `setup()` called from `afterRender` after each Plotly.react
  - Finds `g.annotation[data-index]` and `g[class^="annotation-"][data-index]`
    elements (covers both paper-ref and subplot annotations)
  - Only attaches to annotations with `captureevents: true` (checked via
    `plotDiv._fullLayout.annotations[i]`)
  - Overrides `pointer-events: all` on the `.annotation-text-g` inner group
  - Click: `mousedown` + `touchstart` (fires before Plotly's dragcover)
  - Hover: `mouseenter` / `mouseleave`
  - Callbacks stored in refs to avoid re-binding on every render
  - Previous handlers cleaned up before re-binding
- `Plot.tsx` changes:
  - Removed Plotly event emitter bindings for annotation events
  - `annotationClickRef` flag set from the native click wrapper to
    suppress the outside-click dismiss handler
  - `annotationCleanup()` called on unmount
