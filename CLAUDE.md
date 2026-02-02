# @rdub/agg-plot

Library for aggregated timeseries plotting with react-plotly.js.

## Context

This library extracts reusable plotting utilities from [awair/www](~/c/awair/www), which visualizes air quality sensor data. The goal is to make these patterns available for other projects like [apvd](~/c/rac/apvd/server).

## Spec

See [SPEC.md](./SPEC.md) for the full API design and implementation plan.

## Reference Implementation

The source code to extract from is at `~/c/awair/www/src/`:

| File | What to Extract |
|------|-----------------|
| `hooks/useDataAggregation.ts` | `aggregateData()`, window selection logic |
| `hooks/useMultiDeviceAggregation.ts` | `applyRollingAverage()` |
| `components/AwairChart.tsx` | Plotly trace building patterns |
| `components/AggregationControl.tsx` | Window selector UI component |

Key algorithms to understand:
- **Window aggregation**: Lines 150-250 in `useDataAggregation.ts`
- **Rolling average**: Lines 30-100 in `useMultiDeviceAggregation.ts` (two-pointer O(n))
- **Gap detection**: Lines 180-220 in `useDataAggregation.ts`
- **Trace building**: Lines 617-974 in `AwairChart.tsx`

## Target Use Cases

### 1. APVD Error Plot (`~/c/rac/apvd/server`)
- X-axis: step index (integer)
- Y-axis: error value (log scale)
- Windows: 1, 2, 5, 10, 20, 50, 100, ... steps
- Needs: aggregation, smoothing, stddev bands

### 2. Awair Timeseries (`~/c/awair/www`)
- X-axis: timestamp (date)
- Y-axis: sensor values (temp, co2, humidity, etc.)
- Windows: 1m, 2m, 5m, 10m, 15m, 30m, 1h, 2h, 6h, 12h, 1d, 2d
- Needs: everything in the spec

## Implementation Notes

- Use TypeScript strict mode
- Core algorithms should be framework-agnostic (no React/Plotly imports)
- React hooks in separate subpackage
- Plotly utilities in separate subpackage
- Unit test the core algorithms thoroughly

## Project Structure

```
src/
├── core/
│   ├── aggregate.ts     # Window aggregation
│   ├── rolling.ts       # Rolling average (O(n) two-pointer)
│   ├── windows.ts       # Window selection, validation
│   ├── gaps.ts          # Gap detection, segment splitting
│   └── index.ts
├── react/
│   ├── useAggregation.ts
│   ├── AggregationControl.tsx
│   └── index.ts
├── plotly/
│   ├── traces.ts        # Build Plotly traces
│   ├── layout.ts        # Layout helpers
│   └── index.ts
└── index.ts             # Main exports
```

## Commands

```bash
pnpm install
pnpm build
pnpm test
```
