# pltly

react-plotly.js wrapper — mobile scroll fix, responsive sizing, dark/light themes, legend interactions. Also includes aggregation/smoothing algorithms extracted from [awair/www](~/c/awair/www).

## Spec

See [specs/done/evolve-to-pltly.md](./specs/done/evolve-to-pltly.md) for the evolution plan from `@rdub/agg-plot`.

## Project Structure

```
src/
├── core/            # Framework-agnostic aggregation algorithms
│   ├── aggregate.ts   # Window aggregation (mean/stddev/min/max)
│   ├── rolling.ts     # Rolling average (O(n) two-pointer)
│   ├── windows.ts     # Window selection, validation
│   ├── gaps.ts        # Gap detection, segment splitting
│   ├── modes.ts       # Date vs linear mode wrappers
│   ├── flatten.ts     # Nested ↔ flat format conversion
│   └── index.ts
├── react/           # React hooks and components
│   ├── useAggregation.ts
│   ├── useMultiSeriesAggregation.ts
│   ├── AggregationControl.tsx
│   └── index.ts
├── plotly/          # Plotly layout/trace helpers
│   ├── traces.ts      # Build Plotly traces (line + stddev bands)
│   ├── layout.ts      # Layout helpers, responsive ticks
│   └── index.ts
├── mobile/          # Mobile-specific fixes
│   ├── touch.ts       # dragmode:false + fixedrange for touch scroll
│   └── index.ts
└── index.ts         # Main exports
```

## Subpackage Imports

```ts
import { aggregate } from 'pltly/core'
import { useAggregation } from 'pltly/react'
import { buildTraces } from 'pltly/plotly'
import { autoMobileLayout } from 'pltly/mobile'
```

## Commands

```bash
pnpm install
pnpm build
pnpm test
```
