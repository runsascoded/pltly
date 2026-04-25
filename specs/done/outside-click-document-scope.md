# Restore document-scoped outside-click dismiss in pltly

## Problem

Today (after `9fcf8fbf` "Scope outside-click solo-dismiss to the plot
container"), the only way to unpin a soloed trace is to click empty
space *inside the same plot's legend* (or anywhere else inside the
plot's container DOM). Clicking elsewhere on the page — body
background, page header, sibling components — does not dismiss the
pin.

This is non-obvious. Most users' instinct is "click somewhere else to
deselect", with "somewhere else" meaning anywhere on the page.

The reason for the original scoping was that consumer-rendered
controls outside the plot (toggles, dropdowns, buttons) were
unintentionally dismissing pins when clicked.

## What we want

Default pltly behavior: **a click anywhere outside the plot's legend
items / data points / annotations dismisses the pin** — *except* when
the click target is inside an opt-out region marked
`data-pltly-keep-pin` (or descendant thereof).

Consumers who have ENTRY/EXIT-style toggles that should be sticky
across pin state can wrap them (or any ancestor) with
`<div data-pltly-keep-pin>…</div>` and clicks inside that subtree
will not unpin.

## Concrete edit

In `pltly/src/react/Plot.tsx`, the existing `useEffect` block for
outside-click dismiss is currently scoped to `ref.current` (the plot
container). Change it to scope at `document` and add a single new
exclusion:

```diff
   useEffect(() => {
     if (disableSoloDismiss) return
     if (disableSoloTrace && !onActiveTraceChange) return
-    const container = ref.current
-    if (!container) return
+    const container = ref.current
     const handler = (e: Event) => {
       const target = e.target as Element | null
       if (!target) return
+      // Don't unpin if click originated inside the plot container — those
+      // clicks are handled by plotly_legendclick / plotly_click, or are
+      // background clicks that should still dismiss (handled below).
+      // We *do* want background-of-plot clicks to dismiss, so we don't
+      // early-return on container — instead we let the existing
+      // legend/trace/annotation guards run.
       if (target.closest('.legend .traces')) return
       if (target.closest('.trace')) return
       if (target.closest('.annotation') || annotationClickRef.current) return
+      // Consumer opt-out: any element marked `data-pltly-keep-pin` (or a
+      // descendant) is treated as sticky — clicks there don't dismiss.
+      // Toggles, dropdowns, and other controls that should preserve the
+      // current pin can use this attribute on themselves or an ancestor.
+      if (target.closest('[data-pltly-keep-pin]')) return
       resetSolo()
       userOnResetSolo?.()
     }
-    container.addEventListener('mouseup', handler)
-    container.addEventListener('touchend', handler)
+    document.addEventListener('mouseup', handler)
+    document.addEventListener('touchend', handler)
     return () => {
-      container.removeEventListener('mouseup', handler)
-      container.removeEventListener('touchend', handler)
+      document.removeEventListener('mouseup', handler)
+      document.removeEventListener('touchend', handler)
     }
-  }, [ref, disableSoloTrace, disableSoloDismiss, onActiveTraceChange, resetSolo, userOnResetSolo])
+  }, [disableSoloTrace, disableSoloDismiss, onActiveTraceChange, resetSolo, userOnResetSolo])
```

The `container` local can be removed entirely (it's no longer
referenced after the move). `ref` drops from the dep array.

Update the docstring on the `disableSoloDismiss` prop:

```diff
   /** Disable solo/pin dismiss on outside click (default: false). When false,
-   *  any document-level click outside the plot's legend items / data points
-   *  resets the soloed trace, matching the hover-dismiss behavior. */
+   *  any document-level click outside the plot's legend items / data points
+   *  / annotations / `[data-pltly-keep-pin]` regions resets the soloed
+   *  trace, matching the hover-dismiss behavior. Consumers can mark
+   *  controls (toggles, dropdowns, etc.) with `data-pltly-keep-pin` so
+   *  clicks there preserve the pin. */
   disableSoloDismiss?: boolean
```

## Hover dismiss

`hoverDismiss` (the analogous handler for hover state, see line 695-ish
`onTouchOutside`) is already document-scoped (`document.addEventListener
('touchstart', onTouchOutside, …)`). Add the same `data-pltly-keep-pin`
opt-out for symmetry:

```diff
   const onTouchOutside = (e: TouchEvent) => {
     if (!container.contains(e.target as Node)) {
+      if ((e.target as Element)?.closest?.('[data-pltly-keep-pin]')) return
       resetHover()
     }
   }
```

## Verification (in `hccs/path` after pltly is bumped)

After the bump lands here (or via `pds local pltly` for pre-publish
verification):

1. **Click anywhere on page background** → pin clears ✓
2. **Click `ENTRY` / `EXIT` toggle** → pin clears (until step 5)
3. **Click on the same plot's empty legend space** → pin clears ✓
   (already worked under container scope)
4. **Click on a different plot's legend item** → that plot's solo
   takes over; this plot's pin clears
5. **Wrap a stickiness-needed region (e.g., the ENTRY/EXIT toggle row
   in `RidesPlot.tsx`) with `<div data-pltly-keep-pin>…</div>`** →
   clicks on those toggles preserve the pin

This repo's current ENTRY/EXIT direction toggle and similar controls
are good candidates for the opt-out wrapper. The bump PR for
`hccs/path` should include the `data-pltly-keep-pin` annotation on
those rows so behavior is consistent.

## Why default to permissive (anywhere-on-page)

- Matches user mental model ("I'm done with this view, click somewhere
  else").
- Consumers add stickiness only where it's actually needed — most
  surrounding UI doesn't care about pin state.
- Symmetric with hover-dismiss, which already works document-scoped.
- The opt-out attribute is greppable and self-documenting.

## Non-goals

- No prop-level toggle for the new behavior. The `data-pltly-keep-pin`
  attribute is the single mechanism.
- Container-scoped behavior is not preserved as an option. If a
  consumer wants strict container scoping, they can wrap *everything*
  outside their plot in `data-pltly-keep-pin` — but that's a sign the
  default is wrong for them, and they should file an issue.

## Implementation notes

- Solo-dismiss listener moved from `container.addEventListener` to
  `document.addEventListener`. The `container` local was removed and
  `ref` dropped from the effect dep array, exactly as in the diff.
- Solo-dismiss handler gains a single new early-return guard:
  `if (target.closest('[data-pltly-keep-pin]')) return` — placed after
  the legend / trace / annotation guards.
- For `customHover` outside-touch dismiss (the existing
  `onTouchOutside`, which calls `customHover.dismiss()` rather than the
  spec's `resetHover()`), the same opt-out check is added before
  dismissing.
- Docstring on `disableSoloDismiss` updated to mention annotations and
  the `[data-pltly-keep-pin]` opt-out.
