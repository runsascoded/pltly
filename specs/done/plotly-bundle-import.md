# Configurable Plotly bundle import

## Problem

pltly hardcodes `import('plotly.js-dist-min')` as the default Plotly loader. This:
1. Requires consumers to install a separate `plotly.js-dist-min` package
2. Doesn't work when using a fork's dist branch (which ships `plotly.min.js` but not the `-dist-min` npm wrapper)
3. Always loads the full bundle (~4.8MB) even when a basic bundle (~1.1MB) would suffice

## Current behavior

```ts
// pltly/src/react/Plot.tsx
return import('plotly.js-dist-min').then(m => m.default ?? m)
```

## Proposed behavior

Make the default import path configurable, with smart defaults:

```ts
// Try in order:
// 1. Explicit plotly prop (already supported)
// 2. window.Plotly (already supported)
// 3. Dynamic import from configured bundle
```

### Option A: Build-time configuration

pltly exports multiple entry points:

```ts
// Default: tries plotly.js/dist/plotly.min.js (works with forks)
import { Plot } from 'pltly/react'

// Basic bundle (bar + scatter only, ~1.1MB)
import { Plot } from 'pltly/react/basic'

// Or configure at the provider level:
<PlotlyProvider bundle="basic">  // or "full" or a custom import fn
  <Plot data={...} />
</PlotlyProvider>
```

### Option B: Runtime configuration (simpler)

Change the default import to try multiple paths:

```ts
async function loadPlotly(): Promise<typeof import('plotly.js')> {
  // Try the fork's dist path first (works with pds-managed plotly.js)
  try { return await import('plotly.js/dist/plotly-basic.min.js') } catch {}
  try { return await import('plotly.js/dist/plotly.min.js') } catch {}
  // Fall back to the separate npm package
  try { return await import('plotly.js-dist-min') } catch {}
  throw new Error('No Plotly.js bundle found')
}
```

### Option C: Explicit prop (already exists, just document better)

The `plotly` prop on `<Plot>` already accepts a loader function:

```tsx
<Plot
  plotly={() => import('plotly.js/dist/plotly-basic.min.js')}
  data={...}
/>
```

This works today but requires every `<Plot>` call to pass it. A provider pattern would be cleaner.

## Recommendation

Combine B + C:
- Change the default import chain to try `plotly.js/dist/plotly.min.js` first (works with forks out of the box)
- Add a `<PlotlyProvider>` that lets consumers set the bundle once:
  ```tsx
  <PlotlyProvider loader={() => import('plotly.js/dist/plotly-basic.min.js')}>
    <App />
  </PlotlyProvider>
  ```
- Document the `plotly` prop for one-off overrides

## Bundle sizes (plotly.js v3.3.1)

| Bundle | Size (min) | Traces included |
|--------|-----------|-----------------|
| `plotly-basic.min.js` | 1.1MB | scatter, bar, pie |
| `plotly-cartesian.min.js` | 1.7MB | + box, heatmap, histogram, contour, violin, image |
| `plotly.min.js` | 4.8MB | everything |

For this crashes project, `plotly-basic` covers all needs (bar + scatter only).

## Files to change

| File | Change |
|------|--------|
| `src/react/Plot.tsx` | Change default import chain, add provider context |
| `src/react/PlotlyProvider.tsx` | New: context provider for bundle config |
| `src/react/index.ts` | Export PlotlyProvider |
