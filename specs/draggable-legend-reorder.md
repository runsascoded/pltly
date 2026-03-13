# Draggable legend items for trace reordering

## Problem

In stacked bar charts, trace order determines visual stacking order (bottom → top). The "best" stacking order depends on context — small traces at the bottom are easier to compare, but users may want to reorder interactively. Currently, trace order is fixed at render time by the `data` array order.

Plotly has no built-in legend reordering. The legend items are SVG text elements with click/double-click handlers but no drag support.

## Desired behavior

Legend items (`<g class="traces">` elements inside `.legend`) become drag-reorderable:
- Drag a legend item up or down to change its position
- Stacked traces reorder to match the new legend order
- Order persists across re-renders (via callback to parent)
- Works alongside existing legend interactions (hover highlight, click-to-solo)

## Approach

### New hook: `useLegendDragReorder`

```ts
export function useLegendDragReorder(
  plotRef: React.RefObject<HTMLDivElement>,
  traceNames: string[],
  onReorder: (newOrder: string[]) => void,
): {
  handlers: { onUpdate: () => void }
}
```

**How it works:**

1. After each Plotly render (`onUpdate`), query `.legend .traces` elements
2. Attach `pointerdown` listeners to each legend item
3. On drag start:
   - Clone the dragged element as a floating "ghost" attached to the legend container
   - Apply `opacity: 0.4` to the original element
   - Track pointer position via `pointermove` on `document`
4. On drag move:
   - Update ghost position
   - Determine insertion index by comparing pointer Y to midpoints of other legend items
   - Show a drop indicator (thin line/gap) between items
5. On drag end:
   - Remove ghost and drop indicator
   - If order changed, call `onReorder(newOrder)` with the reordered trace name array
   - Parent re-renders with new `data` array order

### Integration with `Plot` component

New optional props on `<Plot>`:

```ts
interface PlotProps {
  // ...existing props...
  /** Enable drag-to-reorder legend items. Callback receives new trace name order. */
  onTraceReorder?: (newOrder: string[]) => void
}
```

When `onTraceReorder` is provided:
- `useLegendDragReorder` is activated
- The hook's `onUpdate` is called in `afterRender` alongside `useLegendHover`
- Cursor changes to `grab` on legend items (via injected CSS)

### State management

The parent component owns the trace order:

```tsx
const [traceOrder, setTraceOrder] = useState(DEFAULT_ORDER)

// Reorder data array to match traceOrder
const orderedData = useMemo(() => {
  const byName = new Map(data.map(d => [d.name, d]))
  return traceOrder.map(name => byName.get(name)).filter(Boolean)
}, [data, traceOrder])

<Plot
  data={orderedData}
  onTraceReorder={setTraceOrder}
/>
```

### Visual design

- **Drag handle**: The color swatch (`.legendsymbols`) acts as the grab target — it's visually distinct and doesn't conflict with text selection
  - Alternatively, the entire legend item row could be the drag target (simpler, since Plotly legend items don't have text selection anyway)
- **Ghost**: Semi-transparent clone of the legend item, follows pointer with slight offset
- **Drop indicator**: 2px horizontal line in theme-appropriate color, spanning the legend width
- **Cursor**: `grab` on idle, `grabbing` while dragging

### Interaction with other legend features

- **Hover highlight** (`useLegendHover`): Suppress during drag (set a `isDragging` ref, check in mouseover handler)
- **Click-to-solo** (`useSoloTrace`): Ignore clicks that are part of a drag gesture (track `pointerdown` → `pointermove` distance; if > 5px, it's a drag not a click)
- **`disableLegendHover`**: When the consumer manages hover externally (like B&T's `BTMonthlyPlot`), drag reorder should still work independently

### Edge cases

- **Horizontal legends** (`orientation: "h"`): Drag left/right instead of up/down. Detect orientation from legend DOM layout (compare item Y positions — if all equal, it's horizontal)
- **Legend groups** (`legendgroup`): Traces sharing a `legendgroup` should move together as a unit
- **`traceorder` layout property**: Plotly's `layout.legend.traceorder` may fight with manual reordering. The hook should set `traceorder: "normal"` to ensure Plotly respects the data array order.

## Scope

- New file: `src/react/useLegendDragReorder.ts`
- Modifications: `src/react/Plot.tsx` (new prop + hook wiring)
- Works for both vertical and horizontal legends
- No external drag-and-drop library dependency (pure pointer events)
- Should work on touch devices (pointer events cover both mouse and touch)

## Motivation

Primary use case: [hudcostreets/path] B&T traffic visualization — stacked bars by crossing or vehicle type, where trace order significantly affects readability. Smaller traces (Bayonne Bridge, Buses) are more legible at the bottom but users may want to compare specific traces by moving them adjacent.

Also useful for any stacked chart where the "best" ordering is subjective or data-dependent.
