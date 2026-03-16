# Customizable trace styling on highlight

## Problem

When a trace is highlighted (hovered or solo'd in the legend), consumers often want more than just fading the other traces. Common patterns:

- **Bars**: widen the highlighted bar, show text labels above/inside
- **Lines**: thicken the highlighted line
- **All**: adjust zorder so highlighted trace renders on top

Currently pltly's `<Plot>` handles fade internally (via `fadeColor`), but consumers can't customize what happens to the ACTIVE trace. They have to opt out of pltly's fade entirely (`disableLegendHover`) and re-implement everything manually, including hover detection.

## Desired API

A callback or config that lets consumers describe how traces should look in each state:

```tsx
<Plot
  data={data}
  layout={layout}
  // Option A: callback receives trace + state, returns style overrides
  traceStyle={(trace, state) => {
    // state: 'active' | 'faded' | 'normal'
    if (state === 'active' && trace.type === 'bar') {
      return { width: 0.6, text: trace.y.map(String), textposition: 'outside', textfont: { color: '#fff', size: 11 } }
    }
    if (state === 'active' && trace.type === 'scatter') {
      return { line: { width: 8 } }
    }
    // return undefined for default behavior (pltly's fade for 'faded', nothing for 'normal')
  }}
/>
```

```tsx
// Option B: expose activeTrace so consumers can style in their useMemo
const { activeTrace, hoverTrace } = usePlotHighlight()
// Then in useMemo: if (activeTrace === name) { ... wider bars, text labels ... }
```

## Option B is simpler and more flexible

Rather than a complex callback API, just expose the highlight state:

```tsx
// New hook exported from pltly
export function usePlotHighlight(ref: RefObject<HTMLDivElement>, traceNames: string[]): {
  activeTrace: string | null   // solo'd or hovered trace
  hoverTrace: string | null    // currently hovered (transient)
  soloTrace: string | null     // currently solo'd (persistent click)
  isFaded: (name: string) => boolean
  onLegendClick: (event: unknown) => boolean
  onLegendDoubleClick: () => boolean
}
```

This is essentially what `useSoloTrace` + `useLegendHover` already provide, but bundled as a single hook with a stable API. Consumers use it like:

```tsx
const highlight = usePlotHighlight(containerRef, traceNames)

const data = useMemo(() => traces.map(t => ({
  ...t,
  marker: { color: highlight.isFaded(t.name) ? fadeColor(t.marker.color) : t.marker.color },
  width: highlight.activeTrace === t.name ? 0.6 : undefined,
  text: highlight.activeTrace === t.name ? t.y.map(String) : undefined,
})), [traces, highlight.activeTrace])

<Plot
  data={data}
  highlight={highlight}  // passes through to disable internal legend handling
/>
```

Wait — this is basically what `useTraceHighlight` from the existing spec already provides. The missing piece is that `<Plot>` should accept `highlight` and use it instead of internal hooks.

## What's actually needed

1. `<Plot>` already accepts `highlight?: UseTraceHighlightReturn` — **verify this works**
2. The `useTraceHighlight` hook (from the existing spec) needs to be exposed and documented as THE way to do custom highlight styling
3. The `fadeTraces` function in the hook should be optional — consumers who style traces themselves can skip it

## Immediate fix for crashes project

Use `useSoloTrace` + `useLegendHover` (already available from pltly) in the consumer, pass results through to `<Plot highlight={...}>`. This should disable pltly's internal hover/solo and let the consumer manage styling.

## Files to check/change

| File | Change |
|------|--------|
| `src/react/Plot.tsx` | Verify `highlight` prop works, skips internal hooks |
| `src/react/useTraceHighlight.ts` | Expose if not already |
| `src/react/index.ts` | Export useTraceHighlight |
