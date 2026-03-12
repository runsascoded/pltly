# Custom React hover box for Plotly

## Problem

Plotly's built-in `hovermode: "x unified"` tooltip shows one entry per trace at a given x position. When a single logical series is split across multiple Plotly traces (e.g. solid + dotted segments for visual styling), the hover box shows duplicate entries — one per trace, not one per series.

This is a fundamental Plotly limitation: there's no way to group traces for hover deduplication. `legendgroup` groups legend items but has no effect on hover. The workarounds are all bad:

- **`hoverinfo: 'skip'`** on secondary traces: loses hover in the region where only the secondary trace has data
- **Null-gapped shared-x traces**: `hovertemplate` prevents null-skipping; without `hovertemplate`, can't customize format
- **Overlay tricks** (draw full trace underneath, visual-only trace on top): dotted overlay doesn't visually mask the solid line beneath it

### Concrete use case: YTD cumulative deaths plot

Each year is split into two traces:
1. **Solid** line: Jan 1 → today (YTD portion)
2. **Dotted/faded** line: today → Dec 31 (rest-of-year portion)

With `"x unified"`, hovering anywhere shows every year twice. The desired behavior: one entry per year, regardless of how many Plotly traces represent it.

This pattern (multi-segment visual styling per logical series) is common:
- Solid vs projected/forecasted segments
- Observed vs interpolated/estimated segments
- Highlighted vs dimmed portions of time series
- Confidence intervals rendered as separate fill traces

## Proposed solution

A React-rendered hover box that replaces Plotly's native tooltip, driven by Plotly's `plotly_hover` / `plotly_unhover` events. The component:

1. Listens to hover events on the Plotly div
2. Groups trace points by a caller-defined key (e.g. `legendgroup`, or trace `name`)
3. Deduplicates: picks one representative point per group
4. Renders a positioned React `<div>` near the hover location
5. Caller controls the content via a render function

### New hook: `useCustomHover`

```ts
export interface HoverPoint {
  /** Trace index in the data array */
  traceIndex: number
  /** Point index within the trace */
  pointIndex: number
  /** x value */
  x: string | number
  /** y value (null if the trace has no data at this x) */
  y: number | null
  /** Trace name */
  name: string
  /** customdata value at this point, if any */
  customdata: unknown
  /** The full trace object from data[] */
  trace: Partial<PlotData>
}

export interface HoverGroup {
  /** The dedup key for this group */
  key: string
  /** The representative point chosen for this group */
  point: HoverPoint
  /** All points in this group (for advanced rendering) */
  allPoints: HoverPoint[]
}

export interface CustomHoverState {
  /** Currently hovered groups (deduplicated), sorted by trace order */
  groups: HoverGroup[]
  /** The x value being hovered */
  x: string | number | null
  /** Pixel position for tooltip placement */
  position: { x: number; y: number } | null
  /** Whether hover is active */
  isActive: boolean
}

export interface UseCustomHoverOptions {
  /** Plotly div ref */
  plotRef: React.RefObject<HTMLDivElement>
  /** Plotly data array (needed to resolve trace metadata) */
  data: Partial<PlotData>[]
  /** Function to extract the dedup key from a trace. Default: trace.legendgroup ?? trace.name */
  groupKey?: (trace: Partial<PlotData>, traceIndex: number) => string
  /** Within a group, which point to pick as representative. Default: first non-null y */
  pickRepresentative?: (points: HoverPoint[]) => HoverPoint
  /** Debounce ms for unhover. Default: 50 */
  unhoverDelay?: number
}

export function useCustomHover(options: UseCustomHoverOptions): CustomHoverState
```

### Companion component: `<HoverBox>`

A positioned container that renders near the hover location. Handles:
- Viewport-aware positioning (flip left/right/top/bottom to stay on screen)
- Smooth transitions (no jitter on rapid x changes)
- Dark/light theme support via CSS variables
- Optional: match Plotly's hover box styling for visual consistency

```tsx
export interface HoverBoxProps {
  state: CustomHoverState
  children: (groups: HoverGroup[], x: string | number) => React.ReactNode
  /** Offset from cursor position. Default: { x: 10, y: 0 } */
  offset?: { x: number; y: number }
  /** CSS class for the outer container */
  className?: string
}

export function HoverBox({ state, children, offset, className }: HoverBoxProps)
```

### Usage

```tsx
function YtdDeathsPlot({ data, layout }) {
  const plotRef = useRef<HTMLDivElement>(null)

  const hover = useCustomHover({
    plotRef,
    data,
    // Dedup by legendgroup (solid + faded traces share the same group)
    groupKey: (trace) => trace.legendgroup ?? trace.name ?? '',
  })

  return (
    <div style={{ position: 'relative' }}>
      <Plot
        ref={plotRef}
        data={data}
        layout={{ ...layout, hovermode: 'x' }}  // 'x' not 'x unified'
      />
      <HoverBox state={hover}>
        {(groups, x) => (
          <div>
            <div className="hover-header">{formatDate(x)}</div>
            {groups.map(({ key, point }) => (
              <div key={key} style={{ color: point.trace.line?.color }}>
                {key} : {point.y}{point.customdata}
              </div>
            ))}
          </div>
        )}
      </HoverBox>
    </div>
  )
}
```

## Implementation details

### Plotly event wiring

```ts
// In useCustomHover:
useEffect(() => {
  const el = plotRef.current
  if (!el) return

  const onHover = (event: Plotly.PlotHoverEvent) => {
    // event.points has one entry per trace at the hovered x
    // Group by key, pick representatives, compute position
  }

  const onUnhover = () => {
    // Debounced clear
  }

  el.on('plotly_hover', onHover)
  el.on('plotly_unhover', onUnhover)
  return () => {
    el.removeListener('plotly_hover', onHover)
    el.removeListener('plotly_unhover', onUnhover)
  }
}, [plotRef, data, groupKey])
```

### Suppressing Plotly's native hover

When using `useCustomHover`, the caller should:
1. Set `layout.hovermode = 'x'` (not `'x unified'`) — this still fires events but shows individual trace tooltips
2. Set `hoverinfo: 'none'` on all traces to suppress Plotly's native tooltip rendering
3. Keep `hovertemplate` unset (it overrides `hoverinfo`)

Alternatively, pltly could do this automatically via a `<Plot>` prop:

```ts
export interface PlotProps {
  // ... existing props ...
  /** Replace Plotly's native hover with custom React hover. Suppresses native tooltips. */
  customHover?: CustomHoverState
}
```

When `customHover` is provided, `Plot` automatically:
- Sets `hoverinfo: 'none'` on all traces
- Removes any `hovertemplate` from traces
- Sets `hovermode: 'x'` (overriding layout)

### Positioning

The hover box position is derived from `event.points[0]`:
- `event.points[0].xaxis.l2p(x) + xaxis._offset` → pixel x
- Use the plot container's bounding rect for relative positioning
- Flip horizontally if too close to right edge, vertically if too close to bottom

### Theme

Use CSS variables matching pltly's existing theme system:
```css
.pltly-hover-box {
  background: var(--pltly-hover-bg, rgba(26, 26, 46, 0.95));
  border: 1px solid var(--pltly-hover-border, #555);
  border-radius: 4px;
  padding: 6px 10px;
  font-size: 12px;
  pointer-events: none;
  white-space: nowrap;
  z-index: 1000;
}
```

## Files to add/change

| File | Change |
|------|--------|
| `src/react/useCustomHover.ts` | **New** — hook implementation |
| `src/react/HoverBox.tsx` | **New** — positioned container component |
| `src/react/HoverBox.module.css` | **New** — default styles |
| `src/react/Plot.tsx` | Add `customHover` prop for automatic suppression |
| `src/react/index.ts` | Export new hook + component |
| `src/index.ts` | Re-export from react |

## Non-goals

- This does NOT replace Plotly's hover for simple cases. Apps that don't split series across traces should keep using `"x unified"` — it works fine and is zero-config.
- No interaction with `useLegendHover` or `useSoloTrace` — those are orthogonal (legend vs data hover). They compose naturally: legend hover fades traces, custom hover renders the tooltip.
- No built-in formatting — the render function is the caller's responsibility. pltly provides the data and positioning, the app decides how to display it.
