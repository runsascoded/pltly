# pltly

Plotly.js toolkit — mobile support, themes, legend interactions, label placement, aggregation.

## Spec

See [specs/done/evolve-to-pltly.md](./specs/done/evolve-to-pltly.md) for the evolution plan from `@rdub/agg-plot`.

## Project Structure

```
src/
├── core/              # Framework-agnostic aggregation algorithms
│   ├── aggregate.ts     # Window aggregation (mean/stddev/min/max)
│   ├── rolling.ts       # Rolling average (O(n) two-pointer)
│   ├── windows.ts       # Window selection, validation
│   ├── gaps.ts          # Gap detection, segment splitting
│   ├── modes.ts         # Date vs linear mode wrappers
│   ├── flatten.ts       # Nested ↔ flat format conversion
│   └── index.ts
├── react/             # React hooks and components
│   ├── Plot.tsx         # Composed <Plot> with all features wired together
│   ├── useAggregation.ts
│   ├── useMultiSeriesAggregation.ts
│   ├── AggregationControl.tsx
│   ├── useContainerWidth.ts
│   ├── useBreakpoints.ts
│   ├── useTheme.ts
│   ├── useLegendHover.ts
│   ├── useSoloTrace.ts
│   ├── useTraceHighlight.ts  # Decoupled highlight/solo for custom legends
│   ├── usePlotlyBrush.ts     # Selection brushing via Plotly events
│   ├── usePlotlyHoverDismiss.ts
│   ├── useRepelLabels.ts
│   └── index.ts
├── plotly/            # Plotly layout/trace helpers
│   ├── traces.ts        # Build Plotly traces (line + stddev bands)
│   ├── layout.ts        # Layout helpers, responsive ticks, dual Y-axis
│   ├── responsive.ts    # lerp, narrowYearTicks, responsiveMargins
│   ├── fade.ts          # fadeColor, lightenColor
│   ├── theme.ts         # DARK_THEME, LIGHT_THEME, themedLayout
│   ├── repel.ts         # Label repulsion solver
│   ├── repel-types.ts   # RepelPoint, RepelObstacle, RepelLineObstacle, etc.
│   ├── series-style.ts  # Per-series line styling (hsl-nudge, dash)
│   ├── date-ticks.ts    # Two-line date tick formatting
│   ├── colorscale.ts    # Built-in colorscales + sampling utilities
│   └── index.ts
├── mobile/            # Mobile-specific fixes
│   ├── touch.ts         # dragmode:false + fixedrange for touch scroll
│   └── index.ts
├── svg/               # SVG backend (experimental; specs/svg-backend.md)
│   ├── ticks.ts         # Axis ticks: plotly-parity values/labels via d3-format/d3-time-format
│   └── index.ts
└── index.ts           # Main exports
```

## Subpackage Imports

```ts
import { aggregate } from 'pltly/core'
import { useAggregation } from 'pltly/react'
import { buildTraces } from 'pltly/plotly'
import { autoMobileLayout } from 'pltly/mobile'
import { computeTicks } from 'pltly/svg'
```

## Commands

```bash
pnpm install
pnpm build
pnpm test
```
