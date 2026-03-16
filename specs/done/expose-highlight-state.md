# Expose highlight state from `<Plot>`

## Problem

`<Plot>` handles legend hover detection and trace fading internally, but doesn't expose the active/hovered trace identity to consumers. Consumers that need custom styling on highlight (bar widening, text labels, line width changes) must:

1. Disable pltly's built-in hover (`disableLegendHover`)
2. Run their own `useLegendHover` on a wrapper div
3. Feed hover state into their own `useSoloTrace`
4. Apply custom styling in their `useMemo`

This duplicates pltly's hover detection and creates double-hook conflicts when both run simultaneously.

## Desired behavior

`<Plot>` should expose its internal highlight state so consumers can react to it:

```tsx
// Option A: callback
<Plot
    data={data}
    layout={layout}
    onActiveTraceChange={(name: string | null) => {
        // Consumer knows which trace is active (hovered or solo'd)
        // Can use this in useMemo to add custom styling
    }}
/>

// Option B: ref
const plotRef = useRef<PlotHandle>(null)
// plotRef.current.activeTrace, plotRef.current.hoverTrace
<Plot ref={plotRef} data={data} layout={layout} />

// Option C: render prop / children function
<Plot data={data} layout={layout}>
    {({ activeTrace, hoverTrace }) => (
        // Custom overlay or controls based on highlight state
    )}
</Plot>
```

## Recommendation: Option A (callback)

A callback is simplest and most React-idiomatic. Add two optional props:

```ts
interface PlotProps {
    // ... existing props ...
    /** Called when the active (highlighted) trace changes.
     *  null = no trace active (all visible). */
    onActiveTraceChange?: (name: string | null) => void
    /** Called when hover trace changes (transient, before solo).
     *  null = not hovering any legend item. */
    onHoverTraceChange?: (name: string | null) => void
}
```

The consumer stores the value in state and uses it in their `useMemo`:

```tsx
const [activeTrace, setActiveTrace] = useState<string | null>(null)

const styledData = useMemo(() => data.map(t => ({
    ...t,
    width: activeTrace === t.name ? 0.6 : undefined,
    text: activeTrace === t.name ? t.y.map(String) : undefined,
})), [data, activeTrace])

<Plot
    data={styledData}
    layout={layout}
    onActiveTraceChange={setActiveTrace}
/>
```

This works WITH pltly's built-in fade (no need to disable it). The consumer adds extras on top.

## Impact

With this feature, consumer PlotWrapper patterns reduce to just config defaults:
- No `useLegendHover` in the wrapper
- No `disableLegendHover` / `disableSoloTrace`
- pltly handles fade, consumer handles extras via callback

## Files to change

| File | Change |
|------|--------|
| `src/react/Plot.tsx` | Add `onActiveTraceChange` / `onHoverTraceChange` props, fire from existing hooks |
