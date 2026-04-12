# Handling drastic plot structure changes: `resetKey` + auto-detect

## Problem

`pltly`'s `Plot` uses `Plotly.react()` to apply data/layout changes. This is efficient (diff-based), but has known limitations when the plot's *structure* changes drastically — e.g. switching between view modes that have different trace counts, legendgroup assignments, or layout shapes:

- **Traces don't fully clear**: old traces can persist as "ghost" lines
- **Shapes don't remove**: layout shapes from old mode linger
- **Legendgroups stick**: traces that had `legendgroup` in old mode retain grouping behavior in new mode
- **Active-trace / hover state leaks**: solo/pin/hover state from old mode carries over, producing wrong highlighting

Real example from downstream (`hccs/crashes`, `YtdDeathsPlot`): switching from "Faded" view (2 traces per year: solid + faded) to "YTD" view (1 trace per year, clipped to today) left the current-year trace showing full-year data instead of today-clipped, and carried over pin/highlight state that labeled a stale trace.

## Current workaround

Calling code passes a React `key` prop to `Plot` that changes when the mode changes. This unmounts + remounts the component; the unmount effect's `Plotly.purge()` fully clears state, and the fresh `Plotly.react()` starts from scratch. This works but is ad-hoc:

- Not discoverable — users have to know to do this
- Inconsistent across the codebase (some plots use `key`, some don't, each picks different dependencies)
- Easy to forget, causing intermittent bugs

Audit of one downstream (`hccs/crashes/www`):
- `FatalitiesPerYearPlot`: `key={\`${timeGranularity}-${activeType ?? 'all'}-${highlightProjected}\`}`
- `HomicidesComparisonPlot`: `key={rows.length}`
- `CrashPlot`: `key={\`${source}-${data?.length || 0}\`}`
- `YtdDeathsPlot`: (was missing, now `key={viewMode}`)
- `FatalitiesByMonthBarsPlot`, `FatalitiesPerMonthPlot`: no key (likely latent bugs)

## Proposal

### 1. Add `resetKey` prop to `Plot`

```tsx
<Plot
    data={data}
    layout={layout}
    resetKey={viewMode}  // when this changes, do purge+newPlot instead of react
    ...
/>
```

Semantics: when `resetKey` changes between renders, internally call `Plotly.purge(plotDiv)` followed by a fresh `Plotly.react()` (which, on an empty div, is equivalent to `newPlot`). Otherwise fall through to normal `Plotly.react()`.

This is functionally equivalent to the `key` pattern, but:
- Doesn't unmount the React component (avoids re-running hooks / losing refs / triggering parent effects)
- Is explicitly named for its purpose
- Is discoverable via TypeScript intellisense on `<Plot>`

Implementation sketch in `Plot.tsx`:

```tsx
const prevResetKeyRef = useRef(resetKey)
const resetKeyChanged = prevResetKeyRef.current !== resetKey
prevResetKeyRef.current = resetKey

useEffect(() => {
    const plotDiv = plotDivRef.current
    if (!plotDiv || width <= 0 || !loadPlotly) return
    loadPlotly().then(P => {
        if (!plotDivRef.current) return
        const go = resetKeyChanged
            ? (() => { P.purge(plotDivRef.current!); return P.react(plotDivRef.current!, finalData, mergedLayout, mergedConfig) })()
            : P.react(plotDivRef.current!, finalData, mergedLayout, mergedConfig)
        go.then(() => { ... })
    })
    return () => { initializedRef.current = false }
}, [finalData, mergedLayout, mergedConfig, width, afterRender, bindEvents, loadPlotly, resetKey])
```

### 2. Auto-detect "structural change" in dev

_Deferred._ Skipped in initial implementation — speculative and noisy (risk of false
positives for intentional smooth transitions). Revisit if latent bugs actually surface.

### 3. Document the pattern

Add a `README.md` section explaining:
- When `Plotly.react()` suffices (small data updates, same structure)
- When to use `resetKey` (view mode toggles, switching data sources)
- Symptoms of missing `resetKey` (ghost traces, stale shapes, stuck hover state)

## Backward compat

Adding `resetKey` as an optional prop with default `undefined` is fully backward compatible. Existing code using React's `key` prop continues to work unchanged.

## Related

- Downstream pattern used in `hccs/crashes` (`nj-crashes/www`): applied per-plot, inconsistent. This proposal centralizes the concern.
- Similar React pattern: https://react.dev/reference/react/useState#resetting-state-with-a-key — "Reset state with key" is idiomatic React. `resetKey` is the pltly equivalent, scoped to the plot's internal Plotly state rather than the React component.
