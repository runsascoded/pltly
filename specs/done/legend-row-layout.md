# `<LegendRow>`: consistent below-plot toolbar with icons + centered legend

## Problem

Every plot in `nj-crashes` needs a toolbar row below the plot area with:
- **Left-anchored icons**: info (ⓘ), annotation triggers (⚠), settings gear
- **Centered legend items**: type swatches, labels (interactive for solo/fade)
- **Optional buttons**: mode toggles ("By Year" / "By Month"), source selector

Today each plot implements this ad-hoc:
- `FatalitiesPerYearPlot`: custom HTML legend (`showlegend: false`), icons
  in a shared flex row — works but layout code is plot-specific.
- `HomicidesComparisonPlot`: was using Plotly's native SVG legend (centered)
  + HTML icons below — misaligned because HTML can't sit on the same row as
  SVG. Now switched to custom HTML legend with `position: absolute` hack for
  left-anchored icons.
- `YtdDeathsPlot`, `CrashPlot`: similar patterns, each slightly different.

The result is fragile, inconsistent layout code duplicated across plots, and
narrow-screen behavior varies.

## Proposal

Add a `<LegendRow>` (or `<PlotToolbar>`) React component to pltly that
provides a standard 3-slot layout:

```tsx
<LegendRow
  left={<>
    <PlotInfo source={...} />
    <AnnotationTrigger annotations={...} state={...} />
  </>}
  center={<>
    <LegendItem color="#e06080" label="Car crash deaths" />
    <LegendItem color="#60a0e0" label="Homicides" />
    <LegendItem type="line" color="#fff" label="Ratio" />
  </>}
  right={<>
    <ButtonBar>...</ButtonBar>
  </>}
/>
```

### Layout behavior

- **Wide screen (>600px)**: single row. `left` absolutely positioned to the
  left edge. `center` flexed to center. `right` absolutely positioned to the
  right edge (or flows after center).
- **Narrow screen (<600px)**: stacks to two rows. Row 1: centered legend
  items (wrapping if needed). Row 2: icons + buttons, left-justified.
- CSS container query or media query — consumer doesn't need to think about
  breakpoints.

### `<LegendItem>` sub-component

Renders a swatch + label. Supports:
- `type: 'box' | 'line' | 'icon'` — box (colored square), line (horizontal
  stroke), or custom icon (React component)
- `color`: swatch color
- `label`: text label
- `active` / `greyed` / `pinned` state props for solo/fade interaction
- `onClick` / `onMouseEnter` / `onMouseLeave` for interactive legends

This replaces the per-plot `iconLegend` / `iconLegendItem` divs and the
inline `<span style={{ width: 12, height: 12, background: ... }}>` hacks.

### Integration with pltly's `<Plot>`

`<Plot>` could accept a `legendRow` prop (or `belowPlot` render prop) that
gets placed in the correct DOM position relative to the Plotly SVG container.
This avoids the consumer needing to know about z-index / margin / position
tricks.

Alternatively, `<Plot>` could auto-render a `<LegendRow>` when
`showlegend: false` + a `legendItems` prop is provided.

## Benefits

- **Consistent layout** across all plots in the app (and across apps using
  pltly)
- **Responsive** without per-plot CSS hacks
- **Composable**: icons, legend items, and buttons are independently
  provided — no hardcoded assumption about what goes in each slot
- **Accessible**: proper HTML elements vs SVG text for legend labels
- **Interactive**: legend items can drive pltly's solo/fade system natively

## Non-goals

- Replacing Plotly's internal legend for plots that don't need custom
  behavior (simple line charts, etc.)
- Hover-tooltip integration (that's still Plotly's domain)

## Related: `onClickAnnotation` support

Plotly supports `captureevents: true` on annotations, which fires
`plotly_clickannotation`. pltly's `<Plot>` doesn't currently wire this
event. Should expose an `onClickAnnotation` prop so consumers can make
in-plot annotation icons (⚠) clickable — e.g. toggling a details panel.

Currently: in-plot ⚠ is visual-only; the clickable trigger is an HTML
button below the plot. Both should work.

## Related: scroll-position preservation (CLS)

Plots render loading placeholders at the correct plot height, but the
full component height (title + subtitle + toolbar + stats text) varies
as data loads. On page refresh, the browser restores scroll position
against the initial (shorter) layout, then content expands and shifts.

Partial fix: `<LegendRow>` should render at a fixed min-height even
before data loads, so the toolbar row doesn't contribute to CLS. The
bigger fix (lazy-loaded sections like crash tables expanding) is outside
pltly's scope.

## Migration path

1. Build `<LegendRow>` + `<LegendItem>` in pltly
2. Migrate `nj-crashes` plots one at a time (start with HomicidesComparison
   since it's freshest)
3. Deprecate per-plot `plotToolbarCompact` / `iconLegend` CSS classes

## Implementation notes

### What was built

- **`<LegendItem>`** (`src/react/LegendItem.tsx`): swatch + label with
  `type` ('box' | 'line' | 'icon'), `active`/`faded`/`pinned` state props,
  pointer event handlers, and CSS transition on opacity.
- **`<LegendRow>`** (`src/react/LegendRow.tsx`): 3-slot layout (left /
  center / right). Wide mode uses `position: absolute` for side slots with
  flex-centered middle. Narrow mode stacks to two rows: centered legend on
  top, left+right content below. Responsive layout driven by `width` prop
  (JS-based, no container queries — better library compat).
- **`legendRow` prop** on `<Plot>`: renders content below the plot div
  inside the container, so it inherits the container's width and touch
  prevention styles.
- **`onClickAnnotation` prop** on `<Plot>`: wires `plotly_clickannotation`
  event from Plotly, enabling clickable in-plot annotations (e.g. icons
  with `captureevents: true`).
- Both new components exported from `pltly/react`.

### Design decisions

- **JS-driven responsive** (`width` prop) rather than CSS container queries:
  container queries still have edge cases in older WebViews and SSR. The
  consumer already has `useContainerWidth` available.
- **No CSS file** — follows existing pattern of inline CSSProperties. The
  existing `legendStyles.ts` exports remain available for consumers who
  want class-name-based styling.
- **`<LegendItem>` kept minimal**: no built-in `useTraceHighlight` wiring.
  Consumers compose with `highlight.handlers(label)` or their own state.
  This keeps the component usable outside pltly's highlight system.
