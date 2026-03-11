# Configurable Plotly loader for `Plot` component

## Problem

pltly's `Plot` does `import('plotly.js')` for lazy loading. Many consumers use forks or custom builds of plotly.js that lack a standard entry point (e.g. `lib/index.js`), forcing them to add Vite/webpack aliases like:

```ts
{ find: /^plotly\.js$/, replacement: 'plotly.js/dist/plotly-basic.min.js' }
```

This is pltly-imposed boilerplate.

## Solution

Accept an optional Plotly instance or loader, defaulting to `import('plotly.js-dist-min')`.

### Props addition

```tsx
export interface PlotProps {
  /** Pre-loaded Plotly instance, or async loader function.
   *  Default: () => import('plotly.js-dist-min') */
  plotly?: typeof Plotly | (() => Promise<typeof Plotly>)
  // ... existing props
}
```

### Behavior

1. If `plotly` is a Plotly object (has `.react` method), use it directly — no dynamic import
2. If `plotly` is a function, call it to get a `Promise<Plotly>`
3. If omitted, default to `() => import('plotly.js-dist-min')`

### Why `plotly.js-dist-min` as default

- `plotly.js-dist-min` is the standard specifier for the pre-built minified bundle
- It's the most commonly aliased specifier — consumers already have it mapped
- `plotly.js` (bare) resolves to `lib/index.js` which many forks/custom builds don't ship
- react-plotly.js also uses `plotly.js-dist-min` as its recommended pairing

### Usage examples

```tsx
// Default — works if consumer has plotly.js-dist-min installed/aliased
<Plot data={data} layout={layout} />

// Pre-loaded instance (e.g. already on window, or imported at app level)
import Plotly from 'plotly.js/dist/plotly-basic.min.js'
<Plot data={data} layout={layout} plotly={Plotly} />

// Custom loader
<Plot data={data} layout={layout} plotly={() => import('plotly.js/dist/plotly-basic.min.js')} />
```

### Internal changes

In `Plot.tsx`, replace:

```ts
import('plotly.js').then(mod => {
  const P = mod.default ?? mod
```

with:

```ts
const loadPlotly = typeof plotlyProp === 'function'
  ? plotlyProp
  : plotlyProp
    ? () => Promise.resolve(plotlyProp)
    : () => import('plotly.js-dist-min').then(m => m.default ?? m)
```

Also update the `window.Plotly` check to still work as a fast path.

## Verification
- `pnpm run build` passes
- Existing consumers that don't pass `plotly` prop still work (need `plotly.js-dist-min` installed/aliased)
- Consumers passing a Plotly instance skip the dynamic import entirely
