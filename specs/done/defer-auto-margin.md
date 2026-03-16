# Support `deferAutoMargin` config option

## Context

The plotly.js fork (runsascoded/plotly.js) added `config.deferAutoMargin` — when true, defers margin calculation (legend/title/axis label measurement) to a `requestAnimationFrame` after initial render. This gets traces on screen 15-29% faster at the cost of a possible single-frame layout shift as margins adjust.

## What pltly should do

### 1. Expose `deferAutoMargin` as an opt-in prop

Add a `deferAutoMargin` prop (default `false`) to whichever component/hook calls `Plotly.react()`. Pass it through to the plotly config:

```tsx
// In the plot hook or component:
Plotly.react(el, data, layout, {
    ...config,
    deferAutoMargin: deferAutoMargin ?? false,
});
```

### 2. Expose on `PlotlyProvider` for app-wide default

Consumer apps should be able to set this once:

```tsx
<PlotlyProvider
    loader={() => import('plotly.js/basic').then(m => m.default ?? m)}
    deferAutoMargin
>
    {children}
</PlotlyProvider>
```

Individual plots can override if needed.

### 3. Also pass explicit `width`/`height`

For additional perf, pltly could measure the container with `useLayoutEffect` and pass `width`/`height` in the layout. This skips the synchronous `getComputedStyle()` reflow in plotly's `plotAutoSize()`.

This could be a separate prop (`explicitDimensions`?) or automatic behavior when the container ref is available. Consider interaction with `responsive: true` / resize handling.

## Consumer app usage

```tsx
// crashes/www:
<PlotlyProvider
    loader={() => import('plotly.js/basic').then(m => m.default ?? m)}
    deferAutoMargin
>

// Individual plot can opt out:
<Plot data={data} layout={layout} deferAutoMargin={false} />
```

## Fork vs upstream compatibility

pltly declares `plotly.js: ">=2"` as a peer dep — the consumer app provides plotly. `deferAutoMargin` is fork-only (`runsascoded/plotly.js`), but upstream plotly silently ignores unknown config keys. So pltly can safely pass `deferAutoMargin` in the config regardless of which plotly the consumer provides:

- **Fork**: `deferAutoMargin` takes effect, traces render faster
- **Upstream**: config key is ignored, no effect, no error

No fork-specific imports needed in pltly. It's purely a config passthrough.

## Testing

Verify in crashes and path apps:
- Plots render visually identically (margins converge within one frame)
- No visible "jump" for typical plots (bar charts, scatter, dual-axis)
- If a plot has a very long title or many legend items, the shift might be noticeable — document this as a known tradeoff
