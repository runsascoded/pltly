# Awair dashboard migration to pltly

Awair (`~/c/awair/www`) currently uses `@rdub/agg-plot` (pltly's predecessor) and ~1200 LOC of custom Plotly config in `AwairChart.tsx`. This spec covers features pltly needs to reach parity so awair can migrate.

## Context

Awair's chart shows 1-2 metrics (dual Y-axis) × N devices (2-3), with:
- Aggregation + smoothing (rolling average)
- Stddev bands (±σ fill regions)
- Custom legend with hover-highlight and click-to-solo
- Device visual distinction (HSL color nudging, dash patterns)
- Custom two-line x-axis ticks
- Unified hover with synthetic metric header traces
- OG mode (screenshot-specific overrides)

pltly already has: aggregation, `useTheme`, `useLegendHover`, `useSoloTrace`, `usePlotlyHoverDismiss`, `buildTraces`, `createLayout`, mobile scroll fix.

## Phase 1: Direct replacements (no pltly changes needed)

Awair can immediately switch from `@rdub/agg-plot` to `pltly` for:
- `useMultiSeriesAggregation` → already equivalent
- `usePlotlyHoverDismiss` → awair has a local copy (88 LOC) that's ≈identical
- `useTheme()` → replace manual `MutationObserver` on `data-theme` (~20 LOC)
- `mobileSafeConfig()` → awair currently has a manual wheel-event interceptor

## Phase 2: Features to add to pltly

### 2.1 Dual Y-axis support

**Current state:** `createLayout()` and `buildTraces()` only support a single Y-axis.

**Needed:** Awair maps each "metric slot" to a Y-axis (left primary, right secondary). Traces on the right axis use `yaxis: 'y2'`.

**Proposed API changes:**

`buildTraces()`:
```typescript
interface TraceConfig {
  // existing...
  yaxis?: 'y' | 'y2'  // Default: 'y'
}
```

`createLayout()`:
```typescript
interface CreateLayoutOptions {
  // existing...
  yAxis2Title?: string
  yAxis2Type?: 'linear' | 'log'
  yAxis2Side?: 'left' | 'right'  // Default: 'right'
}
```

The layout helper should generate `yaxis2: { overlaying: 'y', side: 'right', ... }` when a second axis is configured.

### 2.2 Gap-aware stddev bands

**Current state:** `buildTraces()` generates stddev bands as contiguous fill regions. If data has null gaps (from aggregation gap detection), Plotly interpolates across the gap, producing misleading fills.

**Needed:** awair's `splitBandSegments()` (~20 LOC) splits band data at nulls into contiguous segments, each becoming a separate pair of lower-bound + fill traces.

**Proposed:** Add gap-splitting to `buildTraces()` internally. When the stddev upper/lower arrays contain nulls, split into segments automatically. No API change needed — just correct behavior.

### 2.3 Multi-series visual distinction (device render strategy)

**Current state:** pltly has `fadeColor()` for legend hover dimming, but no facility for distinguishing multiple series that share a base color.

**Needed:** Awair has `deviceRenderStrategy.ts` (218 LOC) with three strategies:
- `hsv-nudge`: Symmetric HSL offsets per device index (configurable hue/sat/lightness steps)
- `dash`: Same color, different dash patterns (`solid`, `dash`, `dot`, `dashdot`)
- `none`: No distinction

**Proposed API:**
```typescript
// pltly/plotly
interface SeriesStyleConfig {
  strategy: 'hsl-nudge' | 'dash' | 'none'
  hslConfig?: { hueStep: number; saturationStep: number; lightnessStep: number }
}

function getSeriesLineProps(
  baseColor: string,
  seriesIdx: number,
  totalSeries: number,
  config: SeriesStyleConfig,
  baseWidth?: number,
): LineProps
```

This is generic enough for any multi-series chart (not just "devices").

### 2.4 Synthetic metric header traces

**Current state:** `buildTraces()` generates raw + smoothed + stddev traces per metric, but not a "header" trace.

**Needed:** In Plotly's unified hover (`hovermode: 'x unified'`), awair inserts invisible traces with `hovertemplate: '<b>Temperature (°F)</b><extra></extra>'` that serve as section headers in the hover tooltip, separating primary and secondary metrics.

**Proposed:** Add `headerTrace?: boolean` or `hoverHeader?: string` to `TraceConfig` (or metric group config). When set, `buildTraces()` emits an invisible trace before the metric's data traces with a bold label in the hover tooltip.

### 2.5 Custom tick formatting hook

**Current state:** `getResponsiveTicks()` returns `dtick`/`tickformat` for simple cases. Awair has ~70 LOC for custom two-line date ticks: `"3pm\n3/9"` on date boundaries, `"6pm"` for same-day ticks.

**Proposed:**
```typescript
// pltly/plotly
function generateDateTicks(options: {
  range: [Date, Date]
  containerWidth: number
  pxPerTick?: number  // Default: 80
  multiLine?: boolean  // Default: true. "Hour\nM/D" format
}): { tickvals: string[]; ticktext: string[] }
```

Returns explicit `tickvals`/`ticktext` arrays (Plotly `tickmode: 'array'`) with smart interval selection and two-line formatting on date changes.

### 2.6 Trace opacity modulation for legend hover

**Current state:** `useLegendHover` returns `hoverTrace: string | null` and pltly applies `fadeColor()` to dim non-hovered traces. But this only works at the trace-name level.

**Needed:** Awair has a richer hover model:
```typescript
type LegendHoverState =
  | { type: 'device', deviceIdx: number }     // Highlight all traces for a device
  | { type: 'trace', deviceIdx: number, metric: 'primary' | 'secondary' }  // Single trace
  | { type: 'metric', metric: 'primary' | 'secondary' }  // All traces for a metric
```

This enables hovering over a device name to highlight all its traces, or hovering over a metric label to highlight that metric across devices.

**Proposed:** This is tightly coupled to awair's custom legend component. For now, pltly's `useLegendHover` (trace-name based) is sufficient for Plotly's built-in legend. The richer model can stay in awair's `CustomLegend` component, which applies opacity directly to traces via the `opacity` property.

**No pltly change needed** — awair's custom legend is app-specific.

## Implementation order

1. **2.2 Gap-aware stddev bands** — small, self-contained fix in `buildTraces()`
2. **2.1 Dual Y-axis** — moderate, extends `buildTraces()` + `createLayout()`
3. **2.3 Series distinction** — new utility, independent of other changes
4. **2.4 Header traces** — small addition to `buildTraces()`
5. **2.5 Date ticks** — new utility, independent
6. Phase 1 migration in awair (can start after 2.1 + 2.2)

## Out of scope (stays in awair)

- `CustomLegend.tsx` — too app-specific (device names, floor editing, metric dropdowns)
- `useLatestMode.ts` — live-data-specific auto-follow behavior
- OG mode — screenshot-specific font/margin/height overrides
- `ChartControls.tsx` — app-specific control panel
- `DataTable.tsx` — app-specific data display
