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

## Done

Both backends' `<Plot>` (`PlotlyPlot`, `SvgBackendView`), unless a `customHover` replaces the hover.

**Default `hovermode`** (`defaultHovermode`, `src/plotly/hover-defaults.ts`): `'x unified'` when every drawn trace is a bar, histogram, or scatter with lines (an unset `mode` counts as lines); `'y unified'` when all are horizontal bars; `'closest'` with any other type (heatmaps, pies, …) or when every trace is markers-only. A layout's own `hovermode` wins. The user's quote says `hovermode="x"`; this follows the spec's `'x unified'` (one box, the rows in the legend's order). `demo/src/fixtures.ts`' `baseLayout` sets `hovermode: 'closest'`, which its fixtures were written for.

**Boxes on the page's colors** (`withHoverLabelDefaults`):
- Unified boxes: `themedHoverLabel`, as before.
- Per-point boxes (`closest`, `x`, `y`): `hoverlabel.bgcolor` = the paper when it's opaque, else the theme's background (or the layout's own `bgcolor`), and `font.color` = `readableText(bgcolor, [layout.font.color, theme.font])`: the first of those at 4.5:1, else black or white.
- `withHoverColors` gives each trace's box its trace's color as a border (plotly's `hoverlabel.bordercolor`, which it also uses for the box's text unless `font.color` is set, hence the font color above).
- `hoverlabel.bgcolor: 'trace'` keeps plotly's trace-colored boxes (it's stripped before plotly sees it); their text is `readableText` of each trace's color, set only where plotly's `contrast()` (#444 or white) falls short. On `DEFAULT_COLORWAY` that's black on the orange (#444: 2.9:1), cyan (4.3:1) and a few more.
- `traceColors` gives each trace's color as plotly assigns it (`marker` / `line`, else the colorway, skipping hidden traces).
- SVG backend: a per-point name's tag (the rect behind the name, outside the box) takes the box's background when the page shows through the plot and paper, rather than white (plotly's fallback for a transparent background). Plotly's tag stays white over a dark page: it's `plot_bgcolor` over white, which `hoverlabel` can't reach; changing it would be a fork change.
- `readableText` / `contrastRatio` live in `src/core/color.ts`; `hover-defaults.test.ts` checks 4.5:1 on `DEFAULT_COLORWAY` + `#e76624` in both themes, themed and `'trace'`.

**The dock** (`hover: 'dock' | 'auto'`, `dock: HoverDockOptions`; `useHoverDock`, `src/react/HoverDock.tsx`):
- A `.pltly-dock` panel after the plot, at `var(--pltly-dock-height, 6.6em)`, scrolling inside. Its rows are `figureTable`'s row at the active x (the same numbers and formats as the data table), in the legend's order (a stack top-first, a part after its series, the Total last), each with a swatch in its trace's color. `dock.render(readout)` replaces them; `dock.formatX` formats the head.
- At rest: `dock.rest`, else a hint ("Hover over the chart for its numbers; click to pin them", or "Tap the chart for its numbers").
- The pin is disky's `useHoverPin`: `pinned ?? hovered`, so while pinned, hovering elsewhere previews nothing. A click pins (another x moves it, the same x unpins); its ×, Escape, or a click outside unpins; clicks in the dock (`data-pltly-keep-pin`) don't count.
- Touch: hover is ignored under `(hover: none)`; a tap pins; a scrub (SVG's `touch: 'scrub'`, whose hovers carry `pointerType: 'touch'`) moves the pin.
- `'auto'`: the box with a mouse, the dock under `(hover: none)`.
- Under the dock the chart's own hover is off (`customHover`), with `hovermode` `'x'` (`'closest'` for horizontal bars: the SVG backend has no `'y'`).
- Plotly specifics: a click there ends on plotly's drag cover (on `<body>`), which counts as inside; stock plotly (2.x) clicks twice per tap, so a repeat click on the same x within 300ms is dropped; a click outside also clears the hover, since leaving over the drag cover may not unhover.
- The box-vs-dock tradeoff is in `hover`'s doc (`src/react/plot-props.ts`).

`figureTable` gained `columnTraces` (each column's traces, for swatches), and `pointX` / `cellKey` (a hover point's row).

Tests:
- `src/plotly/hover-defaults.test.ts`.
- `src/core/table.test.ts` (`columnTraces`, `pointX`).
- `e2e/hover-defaults.spec.ts`: both backends and themes, for the unified box, per-point boxes with their borders and name tags, and `'trace'` text.
- `e2e/hover-dock.spec.ts`: both backends; hover, the hint, a fixed height, pin / move / unpin by click, Escape, a click outside, ×, clicks in the dock; `'auto'` with a mouse; and on a phone, a tap pins, a tap outside unpins, and a scrub moves the pin.
- Negative controls: each test fails without the piece it covers (legend order, the drag-cover keep, scrub pins, the tap dedupe, `readableText`, `withHoverColors` on either backend, the default hovermode on either, the name tag).
- Demo: `svg-interact.html?fixture=dock` / `dock-auto` / `dock-scrub` / `hover-default` / `hover-point` / `hover-trace`.
