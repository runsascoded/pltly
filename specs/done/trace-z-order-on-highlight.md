# Trace z-order on highlight

## Problem

When a trace is highlighted (hovered or solo'd), it should render on top of other traces. Currently, Plotly's rendering order is determined by trace array order, and the `zorder` trace property (added in Plotly.js v2.30) doesn't reliably override Plotly's internal SVG ordering for bar and scatter traces.

In the crashes project, the "Traffic Deaths vs. Homicides" plot has overlapping grouped bars where the highlighted trace gets drawn behind the other. Setting `zorder: 100` on the active trace doesn't help because Plotly still renders SVG elements in trace-array order for many chart types.

## Desired behavior

When `activeTrace` is set (via hover or solo), the active trace's visual elements (bars, lines, markers) should be drawn on top of all other traces. Non-active traces should be drawn underneath.

## Approach

This should be handled in pltly's trace styling/fading layer (wherever `fadeTraces` or `styledData` is applied), since that's where we already manipulate trace properties based on highlight state.

### Option A: SVG DOM reordering (recommended)

After Plotly renders (in `plotly_afterplot` or a `MutationObserver`), reorder the SVG `<g>` elements for traces so the active trace's group is last (rendered on top). This is the most reliable approach since it works at the DOM level regardless of Plotly's internal ordering.

Implementation sketch:
```ts
// After render, move active trace's SVG group to end of parent
const plotDiv = plotRef.current
const traceGroups = plotDiv.querySelectorAll('.plot .trace')
const activeIdx = /* index of active trace */
if (activeIdx >= 0 && traceGroups[activeIdx]) {
    traceGroups[activeIdx].parentNode.appendChild(traceGroups[activeIdx])
}
```

### Option B: Trace array reordering

Reorder the `data` array so the active trace is last. Downside: this can cause Plotly to re-animate/re-binddata, and breaks legend order.

### Option C: Plotly `zorder` + workarounds

Continue using Plotly's `zorder` property, but also force a `Plotly.react` redraw when active trace changes. May not work for all chart types.

## Scope

- Should work for `bar`, `scatter` (lines), and `scatter` (markers) trace types
- Should integrate with the existing `useSoloTrace` / `useTraceHighlight` highlight state
- Should not break legend ordering or cause unnecessary re-renders

## Context

- Crashes project file: `www/src/njsp/HomicidesComparisonPlot.tsx` — grouped bars where this is needed
- Also relevant for `FatalitiesByMonthBarsPlot.tsx` — grouped year bars
- pltly `fadeTraces` / `styledData` is the natural integration point
