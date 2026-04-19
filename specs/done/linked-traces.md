# Linked traces: secondary traces that follow active legend item

## Problem

Plots often need secondary traces (rolling averages, trendlines, baselines)
that should:
1. Reflect the currently active/soloed trace's data
2. Stay visible during solo/fade (not get dimmed/hidden)
3. Update without triggering a full React re-render + Plotly re-plot

Currently consumers (e.g. BridgeTunnel's 12mo avg line) build these inside
`useMemo` with `legend.activeItem` as a dependency. This causes a re-render
loop: hover → activeItem changes → useMemo recomputes all traces → Plotly
re-plots → legend hover state resets → activeItem goes null → loop.

The symptom: avg line appears briefly on pin-click but disappears on mouseout,
and doesn't appear at all during hover.

## Proposed API

```tsx
<Plot
  data={barTraces}
  linkedTraces={(active, allTraces) => [{
    name: "12mo avg",
    type: "scatter",
    mode: "lines",
    x: allTraces[0]?.x,
    y: rollingAvg(
      active?.y ?? allTraces.reduce((s, t) => s.map((v, i) => v + (t.y[i] ?? 0)), new Array(allTraces[0]?.y.length).fill(0)),
      12
    ),
    line: { color: active ? blendColor(active.marker.color) : "white", width: 4 },
    showlegend: false,
  }]}
/>
```

### Behavior

- `linkedTraces(activeTrace, allDataTraces)` is called whenever `activeTrace`
  changes (hover, pin, or null on reset)
- `activeTrace` is the full trace object (with x, y, marker, etc.) or null
- `allDataTraces` is the original `data` array (before solo/fade styling)
- Returned traces are appended to the Plotly data AFTER solo/fade is applied
- They are excluded from solo/fade logic (never dimmed/hidden)
- Updates use `Plotly.restyle` on just the linked trace indices, not full
  `Plotly.react`, avoiding the hover-reset loop

### Default behavior when no active trace

When `activeTrace` is null (nothing hovered/pinned), the callback receives
null. The consumer decides what to show — typically a total/aggregate line,
or nothing.

## Migration

BridgeTunnel would move from:
```tsx
// Inside useMemo (causes re-render loop)
const avgTrace = { name: "12mo avg", y: rollingAvg(...), ... }
return { data: [...traces, avgTrace], ... }
```

To:
```tsx
<Plot
  data={barTraces}
  linkedTraces={(active, all) => [buildAvgTrace(active, all)]}
/>
```

## Scope

- New prop: `linkedTraces: (active: Data | null, all: Data[]) => Data[]`
- Internal: track linked trace indices, restyle them on activeTrace change
- Exclude linked traces from `useSoloTrace` / fade logic
- Works with both `Plot`-internal solo and `usePinnedLegend`

## Implementation notes

- Callback stored in `linkedTracesFnRef` (ref) to avoid re-renders
- Initial linked traces computed via `useMemo` with `linkedTracesFn(null, data)`
  and appended to `plotData` (which feeds `Plotly.react`)
- `initialLinked` only depends on `data` and whether `linkedTracesFn` exists
  (not on `activeTrace`), so hover/pin changes don't trigger `Plotly.react`
- On `activeTrace` change, a `useEffect` calls the callback and uses
  `Plotly.restyle` on the linked trace indices (baseCount + i), updating
  only those traces without a full re-plot
- `linkedCountRef` tracks how many linked traces exist for index calculation
- Linked traces are appended after `finalData` (post solo/fade), so they
  are never dimmed/hidden by the fade system
