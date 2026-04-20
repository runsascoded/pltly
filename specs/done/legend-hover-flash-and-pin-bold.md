# Fix legend hover flash between items + pinned LI not bolded

## Bug 1: Flash between LIs

When moving the mouse between legend items, there's a brief flash where all
LIs lose their faded state (appear at normal weight/opacity) before the next
item gets its hover state. The plot traces don't flicker, just the legend
item text styling.

Root cause: `mouseout` fires on the old LI before `mouseover` fires on the
new LI. During that gap, `hoveredItem` goes null → legend styles reset to
"all normal" → then `hoveredItem` sets to the new item → styles reapply.

Fix options:
- Debounce the "clear hover" by a few ms (e.g. `requestAnimationFrame`) so
  a quick mouseout→mouseover within the legend doesn't trigger a reset
- Or: only clear hover state on `mouseleave` of the legend container, not
  individual items

## Bug 2: Pinned LI not bolded

When a legend item is clicked to pin (solo), the pinned item's text should
be bolded. This isn't happening — the LI stays at normal weight after click.

The bold styling is applied by `applyPinnedStyling` in `usePinnedLegend`,
called via `onAfterPlot`. Check:
- Is `applyPinnedStyling` actually being called after pin state changes?
- Is the DOM selector finding the right legend text element?
- Does `Plotly.react` (which triggers `onAfterPlot`) fire after the pin
  state change, or does the pin change not trigger a re-render?

Both bugs observed on `/bt` (BridgeTunnel) which uses `disableLegendHover:
true` + `disableSoloTrace: true` with external `usePinnedLegend`.

## Implementation notes

### Bug 1 fix
Increased `useLegendHover`'s mouseout debounce from 0ms to 16ms (one
animation frame). The next `mouseover` on an adjacent item cancels the
timeout before the null-hover state triggers a React render + style reset.

### Bug 2 fix
`applyLegendBold` in `Plot.tsx` was unconditionally setting `fontWeight: ''`
on all legend items when no internal `activeTrace` was set — overriding
`usePinnedLegend`'s `applyPinnedStyling` which had just applied `fontWeight:
'700'` to the pinned item. Fixed by skipping `applyLegendBold` when the
internal legend system is disabled (`highlight` provided OR both
`disableLegendHover` and `disableSoloTrace` are true).
