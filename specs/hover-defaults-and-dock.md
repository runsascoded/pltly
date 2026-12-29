# Hover: readable defaults, and a docked readout

From crashes (2026-12-28). The user, on a crashes chart that used pltly's defaults: "i expect hovermode="x" by default / this TT is low contrast / looks bad. does pltly make "drawer instead of TT" easy/good? … it feels like pltly should make it easy to do a couple good/common things with both of those (and the ways they are similar or contrast)".

## What happens now

- `hovermode` defaults to `closest` on both backends (`src/svg/scene.ts:2750`; `<Plot>` and `themedLayout` don't set one).
- Per-point boxes (`closest`, `x`) take the trace's color as their background and pick `#444` or white text by `contrast()` (`src/svg/hoverLabels.ts:500-507`, `src/core/color.ts:129-132`). A mid-tone trace color (crashes' orange `#e76624`, aqua, yellow) gets white text at well under 4.5:1. The name sits outside the box in the trace color.
- `themedHoverLabel` (on by default) only fixes unified boxes that would be white.
- Every crashes chart that looks right sets its own `hovermode: 'x unified'` and a page-colored `hoverlabel` (crashes now has a helper for it, `themedHoverLabel(colors, isDark)` in `www/src/hooks/usePlotColors.ts`). The three that didn't (`/days`) showed the problem.
- There's no docked readout. `useCustomHover` + `<HoverBox>` give a consumer the pieces for a floating one.

## Proposal

1. **Default `hovermode`**: `'x unified'` for charts whose traces share an x (cartesian bar, line, scatter with lines), `closest` for heatmaps, pies and scatter-only. Plotly's own default is `closest`, so this is pltly's call to make: a pltly default can differ from plotly's when the plotly one is rarely what anyone wants, as long as an explicit `hovermode` wins.
2. **Per-point boxes on the page's colors by default**: the theme's background and text, the trace's color as a swatch (or left border) beside its row, as unified boxes already do. Keep the trace-colored box behind an opt-in (`hoverlabel.bgcolor: 'trace'` or similar). Where a consumer sets `hoverlabel.bgcolor` itself, pick text by WCAG contrast (≥ 4.5:1) rather than `contrast()`'s two-way split.
3. **A docked readout** (`hover: 'dock'`, or a `dock` prop beside `customHover`): the same content a hover box shows, in a panel in normal flow under the chart (or above it, or beside it on wide screens), instead of floating over the data. Behavior, from disky's treemap dock (`$c/disky/packages/treemap/src/Treemap.tsx:1697-1730`, `useHoverPin.ts`), which was itself distilled from pltly's `useTraceHighlight`:
   - **Fixed height** (a CSS variable, default about 4 lines), scrolling inside, so the page below doesn't jump as the content changes.
   - **Resting content** when nothing is hovered: the latest x, or the whole view's totals, or a hint ("Hover or tap a bar for its numbers"). The chart supplies it.
   - **Hover shows, click pins**: the pinned x stays (with a × to unpin) while hovering elsewhere previews nothing, or previews and returns, as `useSoloTrace` does for the legend. Escape or a click outside unpins; clicks inside the dock don't count as outside.
   - **Touch**: hover is ignored on `(hover: none)`; a tap pins. Works with `touch: 'scrub'`: scrubbing updates the dock.
   - **Same content as the box**: a chart switches between float and dock with one prop. The unified rows (swatch, name, value) are the default rendering; a render prop replaces it.
4. **How they differ, documented**: the box is nearest the data and hides it; the dock hides nothing, keeps the reader's place when pinned, and suits phones (no box over the chart under the thumb). Good default: box on desktop, dock under `(hover: none)`. Offer `hover: 'auto'` for that.

## Acceptance

- A plain line or bar chart with no `hovermode` gets a unified box on the page's colors. Per-point boxes pass 4.5:1 for text in both themes on the dataviz palette's categorical slots.
- `hover: 'dock'` renders the unified rows under the chart, at a fixed height. Pinning, Escape, click-outside and touch behave as above. An e2e test covers desktop and a phone viewport.
- crashes can drop `hoverlabel` from most charts (`njsp/*Plot.tsx`, `njdot/CrashPlot.tsx`, `days/*`) and its `themedHoverLabel` helper.
