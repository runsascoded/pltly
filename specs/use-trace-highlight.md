# `useTraceHighlight`: Decoupled trace highlight/solo hook

## Problem

`useLegendHover` is hardwired to Plotly's DOM legend (scans `.legend .traces` elements). Apps with custom legends (agency logos, icon grids, etc.) can't use it. The highlight/solo state machine and trace-fading logic are useful independent of how the legend is rendered.

## Design

Extract a new `useTraceHighlight` hook that owns the state machine + fading, with imperative setters the app calls from its own legend UI. The existing `useLegendHover` + `useSoloTrace` become thin wrappers (or internal details of `Plot.tsx`), preserving BC for apps using Plotly's built-in legend.

### New hook: `useTraceHighlight`

```ts
export interface UseTraceHighlightReturn {
  /** Currently highlighted trace (hover takes priority over solo) */
  activeTrace: string | null
  /** Currently soloed trace (null = all visible) */
  soloTrace: string | null
  /** Call on legend item mouseenter / touchstart */
  setHoverTrace: (name: string | null) => void
  /** Call on legend item click/tap to toggle solo */
  toggleSolo: (name: string) => void
  /** Reset solo state */
  resetSolo: () => void
  /** Apply fade to non-active traces. Pass your Plotly `data` array, get back styled copy. */
  fadeTraces: (data: Array<Partial<PlotData>>) => Array<Partial<PlotData>>
}

export function useTraceHighlight(traceNames: string[]): UseTraceHighlightReturn
```

### Internals

The hook encapsulates the state currently split across `useLegendHover` + `useSoloTrace`:

- **`hoverTrace`** (internal state): set via `setHoverTrace`. 100ms debounce on clear (matching current `useLegendHover` behavior) — caller passes `null` on mouseout, hook debounces internally.
- **`soloTrace`** state + unsolo suppression logic: same as current `useSoloTrace`.
- **`activeTrace`** = `effectiveHover ?? soloTrace ?? null` (same priority as today).
- **`fadeTraces(data)`**: the `styledData` logic from `Plot.tsx` lines 103-113, extracted as a pure function of `activeTrace` + input data. Applies `fadeColor` to hex-colored traces, `opacity: 0.3` fallback for non-hex.

### `Plot.tsx` changes

Add a new prop:

```ts
export interface PlotProps {
  // ... existing props ...
  /** External trace highlight state (for custom legends). When provided, disables
      internal legend hover/solo and uses this instead. */
  highlight?: UseTraceHighlightReturn
}
```

When `highlight` is provided:
- Skip internal `useLegendHover` + `useSoloTrace`
- Use `highlight.fadeTraces(data)` for `styledData`
- `disableLegendHover` and `disableSoloTrace` are implicitly true

When `highlight` is not provided: existing behavior unchanged (internal hooks wire up Plotly DOM legend events).

### Existing hooks

`useLegendHover` and `useSoloTrace` remain exported and unchanged — they're still useful for apps using Plotly's built-in legend directly (not via `<Plot>`). No BC break.

## Usage: custom legend app

```tsx
function MyChart({ data, colorMap }) {
  const names = data.map(d => d.name)
  const highlight = useTraceHighlight(names)

  return (
    <>
      <Plot
        data={data}
        highlight={highlight}
        layout={{ showlegend: false }}
      />
      <MyCustomLegend
        names={names}
        colorMap={colorMap}
        activeTrace={highlight.activeTrace}
        onHover={highlight.setHoverTrace}
        onLeave={() => highlight.setHoverTrace(null)}
        onClick={highlight.toggleSolo}
      />
    </>
  )
}
```

## Files to change

| File | Change |
|------|--------|
| `src/react/useTraceHighlight.ts` | **New** — hook implementation |
| `src/react/Plot.tsx` | Add `highlight` prop, use it when provided |
| `src/react/index.ts` | Export `useTraceHighlight` |

## Non-goals

- pltly does NOT render custom legend UI — that's the app's job
- No changes to `fadeColor`, `useLegendHover`, or `useSoloTrace` APIs
