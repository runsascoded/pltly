# Add event callbacks to `Plot` component

## Context

awair wants to drop `react-plotly.js` and use pltly's `Plot` exclusively. The `Plot` component already calls `Plotly.react()` directly and binds legend events, but it's missing three event callbacks that awair needs:

## Required events

### 1. `onRelayout` — pan/zoom detection
- Fires when user pans or zooms the chart
- Signature: `(eventData: Plotly.PlotRelayoutEvent) => void`
- Bind via: `plotDiv.on('plotly_relayout', handler)`
- awair uses this to sync URL time-range params with chart pan/zoom state

### 2. `onDoubleClick` — custom double-click handler
- Fires on double-click (when Plotly's built-in `doubleClick` config is `false`)
- Signature: `() => void`
- Bind via: `plotDiv.on('plotly_doubleclick', handler)`
- awair uses this to reset to full data view

### 3. `onAfterPlot` — post-render callback
- Fires after every Plotly render completes
- Signature: `() => void`
- Bind via: `plotDiv.on('plotly_afterplot', handler)`
- awair uses this for screenshot-readiness signaling (`window.chartReady = true`)
- Note: pltly already has `onInitialized`/`onUpdate` which fire after `Plotly.react()` resolves, but `plotly_afterplot` is subtly different (fires after the DOM is fully painted)

## Implementation

In `src/react/Plot.tsx`:

1. Add to `PlotProps`:
```ts
onRelayout?: (event: PlotRelayoutEvent) => void
onDoubleClick?: () => void
onAfterPlot?: () => void
```

2. Bind them in the existing `bindLegendEvents` callback (rename to `bindEvents`):
```ts
if (onRelayout) el.on('plotly_relayout', onRelayout)
if (onDoubleClick) el.on('plotly_doubleclick', onDoubleClick)
if (onAfterPlot) el.on('plotly_afterplot', onAfterPlot)
```

3. Re-export `PlotRelayoutEvent` from plotly.js types so consumers don't need a separate `@types/plotly.js` import.

## Verification
- `pnpm run build` passes
- `pnpm run test` passes
- Existing Plot features (legend hover, solo, theme, brush) still work
