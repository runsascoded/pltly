# `usePinnedLegend` — high-level legend pin/hover interaction hook

## Context

Multiple projects (`hccs/path`, `hccs/crashes`, and likely future ones) have independently implemented the same legend interaction pattern on top of pltly's `useLegendHover` and `useSoloTrace`. The pattern involves:

- **Hover** a legend item (LI) to transiently highlight/solo its trace
- **Click** a LI to "pin" it (persistent selection that survives hover-out)
- **Click again** to unpin, **click different LI** to switch pin
- **Click empty space** (plot area, margins, axis) to unpin
- Pinned LI is **bold**, other LIs are faded but still hoverable (showing a clickability cue at ~0.7 opacity)
- When pinned, hovering other LIs does NOT change the plot traces — only the LI text opacity changes as a visual affordance

Each project copy-pastes ~200 lines of ref management (`pinnedRef`, `suppressRef`, `isHoverActiveRef`, `pickerSnapshotRef`), effects, click handlers, DOM styling, and container click handlers. Bugs fixed in one project must be manually ported to others.

This should be a first-class pltly hook, ideally the **default** high-level legend interaction.

## Requirements

### New hook: `usePinnedLegend`

Create `src/react/usePinnedLegend.ts` that wraps `useLegendHover` (and optionally `useTraceLegend` concepts) into a single high-level hook.

#### Inputs

```ts
type PinnedLegendOpts = {
  /** All possible legend items (data keys, not display names) */
  allItems: readonly string[]
  /** Currently selected items */
  selectedItems: string[]
  /** Setter for selected items (hook calls this on hover/pin/unpin) */
  setSelectedItems: (items: string[]) => void
  /** Map from item keys to display names (trace names in Plotly legend) */
  nameMap?: Record<string, string>
  /** Whether this legend dimension is currently active.
   *  For multi-group cases (e.g. station vs dayType toggle), set false
   *  for the inactive group. Default: true */
  active?: boolean
  /** Optional shared containerRef (when multiple hook instances share one plot) */
  containerRef?: React.RefObject<HTMLDivElement>
  /** CSS selectors for elements that should NOT trigger "click to unpin".
   *  Merged with defaults (.legend .traces, .plot-toggles, etc.) */
  unpinExcludeSelectors?: string[]
}
```

#### Outputs

```ts
type PinnedLegendReturn = {
  // Ref to attach to the plot container div
  containerRef: React.RefObject<HTMLDivElement>
  // Trace names (display names, for Plotly)
  traceNames: string[]
  // Raw hover state
  hoverTrace: string | null
  hoveredItem: string | null
  // Pin-aware active item (display name)
  activeItem: string | null
  // Pin-aware selection state
  isAllSelected: boolean
  isFaded: (traceName: string) => boolean
  // Hover-inclusive effective selection (for downstream filtering)
  effectiveItems: string[]

  // Handlers to spread onto Plot component
  onLegendClick: (event: unknown) => boolean
  onLegendDoubleClick: () => boolean
  onAfterPlot: () => void

  // Handler for container div onClick
  onContainerClick: (e: React.MouseEvent) => void

  // Picker integration: resets pin, updates restore-snapshot
  onPickerChange: (items: string[]) => void

  // Programmatic unpin
  clearPin: () => void

  // State query
  isPinned: boolean
}
```

### Behavior specification

#### Hover (no pin active)
- Mouse enters LI → `setSelectedItems([hoveredItem])` immediately
- Mouse leaves all LIs → `setSelectedItems([...pickerSnapshot])` (restore)
- Moving between adjacent LIs → seamless (no flicker, no timeout; LIs must be flush/contiguous)
- `isFaded(name)` returns true for non-hovered traces
- `activeItem` = hovered item's display name
- `effectiveItems` = `[hoveredItem]`

#### Click to pin
- Click while hovering → pin that item
- `pinnedRef` tracks which item is pinned
- On hover-out after pin → state stays as `[pinnedItem]` (no restore)
- `isPinned` = true

#### While pinned
- Plot traces: only pinned trace is highlighted/visible (consumer applies via `isFaded`)
- Pinned LI: **bold** (`fontWeight: 700`), full opacity
- Other LIs: faded (`opacity: 0.4`), but hoverable
- Hovering a non-pinned LI: that LI goes to `opacity: 0.7` (clickability cue), but plot traces do NOT change
- Hovering does NOT update `effectiveItems` or `isFaded` when pinned

#### Unpin
- Click pinned LI again → unpin, suppress hover re-highlight until mouse leaves
- Click different LI while pinned → switch pin to that item
- Click empty space in plot container → unpin (excluding legend items, toggles, dropdowns per `unpinExcludeSelectors`)
- `clearPin()` → programmatic unpin (for × buttons, keyboard shortcuts)
- After unpin, `setSelectedItems([...pickerSnapshot])` restores previous multi-select

#### Picker snapshot
- `onPickerChange(items)` updates the "restore point" and clears any pin
- This is what gets restored on unpin or hover-out

#### DOM styling (via `onAfterPlot`)
- Reattaches `useLegendHover` handlers (Plotly recreates DOM on re-render)
- Applies opacity/bold styling to legend items based on pin/hover state
- Must also run via `useEffect` on selection changes (not just after Plotly re-render)

### Changes to existing hooks

#### `useLegendHover`
- Remove the 100ms mouseout debounce — legend items are flush (0px gaps verified), so no debounce is needed. Direct `setHoverTrace(name)` on mouseover, `setHoverTrace(null)` on mouseout.
- Optionally accept `debounceMs` parameter (default 0) for cases where items aren't flush.
- Accept optional external `containerRef` parameter.

#### `useSoloTrace`
- `usePinnedLegend` supersedes `useSoloTrace` for most use cases. `useSoloTrace` can remain for simple cases but `usePinnedLegend` should be the recommended approach.

### Multi-line text size estimation (`repelLabels`)

While not directly related to pinning, fix `estimateTextSize` in `src/plotly/repel.ts` to handle multi-line text:

```ts
function estimateTextSize(text: string, fontSize: number): { w: number; h: number } {
  const lines = text.split(/\n|<br\s*\/?>/)
  const maxLineLen = Math.max(...lines.map(l => l.replace(/<[^>]*>/g, '').length))
  return {
    w: maxLineLen * fontSize * 0.6,
    h: lines.length * fontSize * 1.4,
  }
}
```

Also add connector-crossing penalty in the repel solver (penalize label placements whose arrow line would cross a `lineObstacle`):

```ts
// In scoring loop, after line obstacle rect overlap check:
if (options.connectors) {
  for (const ls of lineSegs) {
    if (segmentsIntersect(pp.px, pp.py, cx, cy, ls.seg.x0, ls.seg.y0, ls.seg.x1, ls.seg.y1)) {
      score += 50
    }
  }
}
```

And fix annotation coordinate convention in `buildAnnotations` when `connectors` is enabled:
- `x/y` = arrowhead (data point), `ax/ay` = text position (Plotly convention)
- Set `xanchor: 'center'`, `yanchor: 'middle'` explicitly
- Add `standoff: 4` to keep arrow tip slightly off the data point

## Implementation Notes

### Reference implementations
- **Primary**: `/Users/ryan/c/hccs/path/www/src/usePinnedLegend.ts` (most complete, battle-tested)
- **Also**: `/Users/ryan/c/hccs/path/www/src/useTraceLegend.ts` (lower-level hook it wraps)
- **Consumer**: `/Users/ryan/c/hccs/crashes/www/src/njsp/FatalitiesPerYearPlot.tsx` (simpler copy)

### Key gotchas discovered during development
1. **New array references cause infinite re-renders**: `allItems` must be a stable reference (not `[...ARRAY]` on every render). Document this clearly.
2. **`prevHoveredRef` guard**: The hover effect needs to skip if `hoveredItem` hasn't actually changed, even if the effect re-runs due to other dep changes. Without this, `setSelectedItems` creates a new array → re-render → effect re-fires.
3. **Shared `containerRef`**: When two `usePinnedLegend` instances share one plot (e.g. station + dayType groups), the `containerRef` must be passed through to `useLegendHover` so DOM event handlers attach to the right element. The internal `useRef` won't be connected to any DOM.
4. **`onAfterPlot` timing**: Plotly recreates legend DOM on re-render, so `useLegendHover.attach()` must be called in `onAfterPlot`. Pinned styling must also be re-applied at that point.
5. **Subtitle layout shift**: When hover causes filter badges to appear/disappear, the plot shifts vertically, causing the hovered LI to lose hover → flicker. The subtitle container needs `min-height` to prevent this.

### Export from package
- Export `usePinnedLegend` from `pltly/react`
- Export types `PinnedLegendOpts` and `PinnedLegendReturn`
- Keep `useLegendHover` and `useSoloTrace` exported for simpler use cases

## Acceptance Criteria

1. `usePinnedLegend` hook exists in `src/react/usePinnedLegend.ts` and is exported from `pltly/react`
2. Hover highlights immediately (no debounce lag), unhover restores immediately
3. Click pins trace (bold LI, others faded), click again unpins
4. Click different LI while pinned switches pin
5. Click empty space unpins
6. Hovering non-pinned LIs while pinned shows 0.7 opacity cue but doesn't change plot
7. `effectiveItems` and `isFaded` correctly reflect pin/hover/suppress state
8. Multiple instances sharing a `containerRef` work (multi-group case)
9. `onPickerChange` resets pin and updates restore snapshot
10. `clearPin()` works for programmatic unpin
11. No infinite render loops from array reference instability
12. `useLegendHover` mouseout debounce removed (or configurable, default 0)
13. `estimateTextSize` handles `<br>` and `\n` multi-line text
14. Repel solver penalizes connector lines crossing trace obstacles
15. Annotation `buildAnnotations` uses correct Plotly coordinate convention for connectors
