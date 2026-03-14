# Dual-axis tick density API

## Problem

`alignDualAxes` currently accepts `minTicks`/`maxTicks` as flat numbers. Callers want either:
- A pixel-density target (responsive to plot height), or
- An explicit tick-count range

These are mutually exclusive inputs to the same underlying algorithm (which searches over candidate tick counts).

## Current API

```ts
interface AlignDualAxesOptions {
  range1: [number, number]
  range2: [number, number]
  minTicks?: number   // default 4
  maxTicks?: number   // default 8
  includeZero?: boolean
}
```

## Proposed API

Replace `minTicks`/`maxTicks` with a discriminated union:

```ts
type TickDensity =
  | { pxPerTick: { min: number; max: number } }
  | { nticks: { min: number; max: number } }

interface AlignDualAxesOptions {
  range1: [number, number]
  range2: [number, number]
  density?: TickDensity
  includeZero?: boolean
}
```

When `density` is omitted, use a sensible default (e.g. `{ nticks: { min: 4, max: 8 } }`).

### `pxPerTick` mode

Caller passes the plot area height (in px). The algorithm computes the tick-count search range:

```ts
const minN = Math.floor(height / density.pxPerTick.max)
const maxN = Math.ceil(height / density.pxPerTick.min)
```

Then searches `n = minN..maxN` as today.

For the React hook (`useAlignedDualAxes`), add an optional `height` parameter. When `pxPerTick` is used without `height`, warn and fall back to `nticks: { min: 4, max: 8 }`.

### `nticks` mode

Direct replacement for current `minTicks`/`maxTicks`:

```ts
// Before
{ minTicks: 8, maxTicks: 12 }
// After
{ density: { nticks: { min: 8, max: 12 } } }
```

## Score tuning

Currently the algorithm scores candidates purely by waste (padding beyond data range). Could also add a soft preference for the middle of the search range, so e.g. `nticks: { min: 4, max: 12 }` doesn't always pick 4 or 12 — it would mildly prefer ~8. This is optional and could be a follow-up.

## BC

Keep `minTicks`/`maxTicks` as deprecated aliases that map to `{ nticks: { min, max } }` internally. Remove in next major.

## Files to change

| File | Change |
|------|--------|
| `src/plotly/dual-axis.ts` | Accept `TickDensity`, compute search range from either mode |
| `src/react/useAlignedDualAxes.ts` | Add optional `height` param, pass through to `alignDualAxes` |
