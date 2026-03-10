# Brush and linked interaction

## Context

pltly supports trace-level interactions (legend hover → fade, click → solo) but has no API for **selection brushing** — letting users drag to select a range on a plot, then communicating that selection to other views.

### Motivating use case

The [NJ crashes project][crashes] has a stacked bar chart (`CrashPlot`) showing crashes per year by severity, alongside:
- A Leaflet crash map showing individual crash locations
- Tables listing individual crashes with pagination

Desired interaction: user drags to select a year range on the bar chart → map and table filter to only show crashes in that range. Or: user clicks a county bar segment → linked map highlights that county.

[crashes]: https://github.com/hudcostreets/crashes

## Implemented API

### `usePlotlyBrush(containerRef, opts?)`

Captures Plotly's native `plotly_selected` and `plotly_deselect` events, normalizes the selection into a typed range.

```ts
import { usePlotlyBrush } from "pltly/react"

const ref = useRef<HTMLDivElement>(null)
const { selection, clearSelection, setup } = usePlotlyBrush(ref, {
    axis: 'x',           // 'x' | 'y' | 'xy' (default: 'x')
    setDragmode: true,   // auto-set Plotly's dragmode to 'select' (default: true)
})

// For 'x' or 'y': selection is { r0: number, r1: number } | null
// For 'xy': selection is { x0, x1, y0, y1 } | null
```

The hook:
1. On `setup()`, optionally sets `layout.dragmode = 'select'` via `Plotly.relayout`
2. Listens for `plotly_selected` event on the Plotly div
3. Extracts the selection range from the event data
4. Returns normalized `BrushSelection1D` (`{ r0, r1 }`) or `BrushSelection2D` (`{ x0, x1, y0, y1 }`)
5. Listens for `plotly_deselect` to clear selection
6. `clearSelection()` resets state and calls `Plotly.relayout` to clear selection box

### Integration with `<Plot>`

```tsx
<Plot
  data={data}
  layout={layout}
  brush={{ axis: 'x' }}
  onBrushChange={(selection) => setYearRange(selection)}
/>
```

`brush` prop accepts `true` (defaults) or a `UsePlotlyBrushOptions` object. `onBrushChange` fires when the selection changes.

### Types

```ts
interface BrushSelection1D { r0: number; r1: number }
interface BrushSelection2D { x0: number; x1: number; y0: number; y1: number }
type BrushSelection = BrushSelection1D | BrushSelection2D
```

1D selections use `r0`/`r1` (axis-agnostic range bounds) since the caller already knows which axis they selected on.

## Design decisions

- **Plotly-native selection**: Use `plotly_selected` rather than reimplementing drag-to-select. Plotly already renders the selection box and handles touch/mouse.
- **Axis-specific**: Most brushing is 1D (time range on x-axis). The `axis` option keeps the API simple for the common case.
- **No shared context**: Cross-view coordination (sharing selection with a Leaflet map, table, etc.) is the app's responsibility. A generic key→value context store doesn't add value over what React/zustand/URL params already provide.
- **No opinion on filtering**: pltly provides the selection state; the app decides how to filter. This keeps pltly view-framework-agnostic.

## Future extensions

- **Point selection**: `usePlotlyClick` for clicking individual data points (returns point index + trace)
- **Lasso selection**: Support `dragmode: 'lasso'` for irregular selections
- **Bidirectional brushing**: Highlight corresponding data in the source plot when hovering in a linked view
