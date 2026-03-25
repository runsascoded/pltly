# Configurable fade opacity

## Problem

pltly's `<Plot>` uses a fixed fade behavior (HSL desaturation or opacity 0.3 for light colors). Some consumers need configurable fade levels — e.g. the YTD Deaths plot has "Dim" (greyed trace opacity) and "Future" (rest-of-year opacity) sliders that users can adjust.

Currently these consumers must disable pltly's fade entirely and manage their own, duplicating hover detection + trace styling.

## Proposal

Add a `fadeOpacity` prop to `<Plot>`:

```tsx
<Plot
    data={data}
    layout={layout}
    fadeOpacity={0.4}  // 0-1, default: use fadeColor's auto behavior
/>
```

When set, `fadeColor` uses this opacity instead of its default behavior (HSL desaturation / 0.3 for light). This lets consumers control the fade level without reimplementing hover detection.

For consumers that need DIFFERENT opacities per trace or per section (like YTD's Dim vs Future), they'd still manage their own fade in `useMemo` and use `onActiveTraceChange` to know which trace is active. But at least the hover detection comes from pltly.

## Files to change

| File | Change |
|------|--------|
| `src/react/Plot.tsx` | Add `fadeOpacity` prop, pass to `styledData` |
| `src/plotly/fade.ts` | `fadeColor` already supports `{ opacity }` opt — just needs to be wired |
