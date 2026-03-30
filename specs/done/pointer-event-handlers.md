# Use pointer events for input-aware legend handlers

## Problem

The current `handlers()` method uses `matchMedia('(hover: hover)')` to detect touch devices. This is a device-level check evaluated once at load time. It fails on iPad, which supports both finger (no hover) and Apple Pencil (has hover) — the media query returns one answer for both input types.

Result: Apple Pencil loses hover-to-preview behavior on iPad because the device is classified as "no hover".

## Fix

Replace `onMouseEnter`/`onMouseLeave` with `onPointerEnter`/`onPointerLeave` and check `event.pointerType` per-event:

```ts
handlers: (label: string) => ({
  onPointerEnter: (e: React.PointerEvent) => {
    if (e.pointerType !== 'touch') setHoverTrace(label)
  },
  onPointerLeave: (e: React.PointerEvent) => {
    if (e.pointerType !== 'touch') setHoverTrace(null)
  },
  onClick: () => {
    if (pinnedTrace === label) setHoverTrace(null)
    togglePin(label)
  },
})
```

This gives correct behavior per-input-device on the same hardware:

| Input | Hover | Click | Behavior |
|---|---|---|---|
| Mouse | `pointerType: 'mouse'` | click | hover→preview, click→pin |
| Apple Pencil | `pointerType: 'pen'` | tap | hover→preview, tap→pin |
| Finger | `pointerType: 'touch'` | tap | no hover, tap→pin |

Remove the `matchMedia('(hover: hover)')` check — it's no longer needed.

## Return type update

```ts
interface TraceHighlightHandlers {
  onPointerEnter: (e: React.PointerEvent) => void
  onPointerLeave: (e: React.PointerEvent) => void
  onClick: () => void
}
```

This is a breaking change for the `handlers()` return type (mouse events → pointer events). Pointer events are supported in all modern browsers and bubble the same way as mouse events. Consumer code using `{...highlight.handlers(label)}` on a `<div>` will work without changes — React handles both event types on any element.
