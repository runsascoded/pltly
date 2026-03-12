# Aligned gridlines for dual y-axis plots

## Problem

Dual y-axis plots have independent tick/gridline spacing for `yaxis` and `yaxis2`. This produces misaligned gridlines that look cluttered and make the chart harder to read — the eye can't easily associate a data point with the grid.

Example: a "Traffic Deaths vs. Homicides" chart with Deaths (0–40) on the left and Ratio (0–1.6) on the right. Plotly picks independent "nice number" intervals for each axis, so gridlines land at different y-pixel positions.

## Goal

A utility that computes aligned `dtick` + `range` for two y-axes, such that they have the **same number of gridlines** (so gridlines coincide). Both axes should show "round numbers" from the 1-2-2.5-5-10 family. The specific values at each gridline don't need to correspond — only the pixel positions need to match.

## Key insight

The biggest jump between consecutive nice numbers is 2× (1→2, 2.5→5). So for any target tick count N, there's always a nice interval that covers the data range in N or N±1 ticks. This means alignment should essentially always work without excessive whitespace.

## Algorithm

Given data spans `span1 = max1 - min1` and `span2 = max2 - min2`:

1. **Generate candidate nice intervals** for each axis: `1, 2, 2.5, 5` × powers of 10, covering the plausible range for each span.
2. **For each candidate `dtick`**, compute the number of ticks needed: `N = ceil(span / dtick)`.
3. **For each tick count N** in the desired range (e.g. 5–10, partly based on plot height):
   - Find the smallest nice `dtick1` where `ceil(span1 / dtick1) <= N`.
   - Find the smallest nice `dtick2` where `ceil(span2 / dtick2) <= N`.
   - Compute actual ranges: `[floor(min/dtick)*dtick, floor(min/dtick)*dtick + N*dtick]` for each.
   - Score by wasted whitespace (padding beyond data range).
4. **Pick the N** that minimizes wasted space.

### Edge cases

- **One axis includes 0**: common for bar charts. If data starts at 0, the axis range should start at 0.
- **Negative values**: handled naturally — `floor(min/dtick)*dtick` produces a nice lower bound regardless of sign. The tick count `N` just covers the full span; the gridline y-values on the two sides are independent.
- **Very different scales**: e.g. left 0–700, right 0–2.5. Works fine: `dtick=100` and `dtick=0.5`, both with 7 gridlines → 0–700 and 0–3.5.

## API

### `alignDualAxes(options): DualAxisAlignment`

```ts
export interface AlignDualAxesOptions {
  /** Data range for left (y) axis */
  range1: [number, number]
  /** Data range for right (y2) axis */
  range2: [number, number]
  /** Min number of gridlines. Default: 4 */
  minTicks?: number
  /** Max number of gridlines. Default: 8 */
  maxTicks?: number
  /** If true, force axis to include 0. Default: true */
  includeZero?: boolean
}

export interface DualAxisAlignment {
  /** Aligned axis config for yaxis */
  yaxis: { range: [number, number]; dtick: number }
  /** Aligned axis config for yaxis2 */
  yaxis2: { range: [number, number]; dtick: number }
  /** Number of gridlines (shared) */
  tickCount: number
}
```

### Usage with Plotly layout

```ts
import { alignDualAxes } from 'pltly/plotly'

const alignment = alignDualAxes({
  range1: [0, 40],   // Deaths
  range2: [0, 1.6],  // Ratio
})

const layout = {
  yaxis: { ...alignment.yaxis, title: 'Deaths' },
  yaxis2: { ...alignment.yaxis2, title: 'Ratio', overlaying: 'y', side: 'right' },
}
```

### React hook (convenience)

```ts
import { useAlignedDualAxes } from 'pltly/react'

// Auto-computes ranges from data arrays
const alignment = useAlignedDualAxes({
  values1: deathCounts,  // number[]
  values2: ratios,       // number[]
})
```

## Files

| File | Change |
|------|--------|
| `src/plotly/dual-axis.ts` | **New** — `alignDualAxes` algorithm |
| `src/plotly/index.ts` | Export |
| `src/react/useAlignedDualAxes.ts` | **New** — React convenience hook |
| `src/react/index.ts` | Export |
| `tests/dual-axis.test.ts` | **New** — unit tests for alignment |

## Verification

- Test: `alignDualAxes({ range1: [0, 40], range2: [0, 1.6] })` produces same tick count with round values on both axes
- Test: `alignDualAxes({ range1: [0, 700], range2: [0, 2.5] })` handles very different scales
- Test: `alignDualAxes({ range1: [-10, 40], range2: [0, 2] })` — span=50, span=2 → e.g. dtick=5 / dtick=0.2, N=10
- Test: axes starting at 0 stay at 0
- Visual: the screenshot examples should have coinciding gridlines after applying the alignment
