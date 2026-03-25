# Drop `plotly.js-dist-min` import

## Problem

`Plot.tsx` dynamically imports `plotly.js-dist-min` as the default Plotly loader. This is a separate npm package containing a pre-built CJS bundle of upstream plotly.js. Consumers using a plotly.js fork (now ESM) must add a vite alias hack to redirect this import to their fork.

## Fix

In `src/react/Plot.tsx`, change:

```ts
return import('plotly.js-dist-min').then(m => (m as any).default ?? m)
```

to:

```ts
return import('plotly.js').then(m => (m as any).default ?? m)
```

Also update the JSDoc comment above it, and remove the `src/plotly.js-dist-min.d.ts` type stub (add a `plotly.js` one if needed).

## Why

- `plotly.js` fork is now ESM with `"type": "module"` — bundlers handle it directly
- Eliminates the need for consumers to alias `plotly.js-dist-min` → fork in their vite config
- One less phantom npm package in the dependency story
