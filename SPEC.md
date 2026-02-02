# @rdub/agg-plot

Aggregated timeseries plotting library for large datasets. Wraps react-plotly.js with windowed aggregation, rolling averages, and stddev bands.

## Motivation

When plotting large timeseries (10k-1M+ points), rendering every point is:
- Slow (Plotly struggles with >10k points)
- Wasteful (more points than pixels)
- Noisy (hard to see trends)

This library provides:
1. **Window aggregation**: Reduce points to ~1 per N pixels, computing mean/stddev per window
2. **Rolling smoothing**: Optional centered rolling average to show trends
3. **Uncertainty visualization**: Stddev bands showing variance within windows
4. **Responsive sizing**: Auto-adjust window size based on container width

## Prior Art

Extracted from [awair/www](https://github.com/runsascoded/awair) timeseries visualization, which handles multi-device air quality sensor data with:
- Adaptive window sizing (1m to 2d windows)
- Rolling averages with O(n) two-pointer algorithm
- Gap detection to prevent interpolation across missing data
- Synchronized brushing with data tables

## Architecture

```
@rdub/agg-plot
├── core/           # Framework-agnostic algorithms
├── react/          # React hooks
├── plotly/         # Plotly trace builders
└── index.ts        # Main exports
```

---

## Core Algorithms (`core/`)

### `aggregate.ts` - Window Aggregation

```typescript
export interface AggregateOptions<T> {
  /** Function to extract x-value (time or step index) */
  getX: (d: T) => number
  /** Metric keys to aggregate */
  metrics: string[]
  /** Function to get metric value */
  getValue: (d: T, metric: string) => number | null
  /** Window size in x-units */
  windowSize: number
  /** Optional: threshold for gap detection (multiple of windowSize) */
  gapThreshold?: number  // default: 3
}

export interface AggregatedPoint {
  /** Window start x-value */
  x: number
  /** Window end x-value */
  xEnd: number
  /** Per-metric aggregations */
  metrics: Record<string, {
    mean: number
    stddev: number
    min: number
    max: number
    count: number
  }>
  /** Whether this is a gap marker (null values) */
  isGap?: boolean
}

/**
 * Aggregate data into windows with mean/stddev per metric.
 * Inserts gap markers where data is missing.
 */
export function aggregate<T>(
  data: T[],
  options: AggregateOptions<T>
): AggregatedPoint[]
```

### `rolling.ts` - Rolling Average

```typescript
export interface RollingOptions<T> {
  getX: (d: T) => number
  metrics: string[]
  getValue: (d: T, metric: string) => number | null
  /** Window size in x-units (centered: ±windowSize/2) */
  windowSize: number
}

export interface SmoothedPoint<T> {
  /** Original data point */
  original: T
  /** Per-metric smoothed values */
  smoothed: Record<string, {
    mean: number
    stddev: number
    count: number  // points in window
  }>
}

/**
 * Apply centered rolling average with O(n) two-pointer algorithm.
 * Computes mean and stddev within rolling window.
 */
export function rolling<T>(
  data: T[],
  options: RollingOptions<T>
): SmoothedPoint<T>[]
```

### `windows.ts` - Window Selection

```typescript
export interface WindowConfig {
  /** Human-readable label */
  label: string
  /** Size in x-units */
  size: number
}

/** Standard time-based windows */
export const TIME_WINDOWS: WindowConfig[] = [
  { label: '1m', size: 60_000 },      // 1 minute in ms
  { label: '2m', size: 120_000 },
  { label: '5m', size: 300_000 },
  { label: '10m', size: 600_000 },
  { label: '15m', size: 900_000 },
  { label: '30m', size: 1_800_000 },
  { label: '1h', size: 3_600_000 },
  { label: '2h', size: 7_200_000 },
  { label: '6h', size: 21_600_000 },
  { label: '12h', size: 43_200_000 },
  { label: '1d', size: 86_400_000 },
  { label: '2d', size: 172_800_000 },
]

/** Generate step-based windows (1, 2, 5, 10, 20, 50, ...) */
export function generateStepWindows(maxSteps: number): WindowConfig[]

/**
 * Find optimal window size for target point count.
 * Uses log-space distance to minimize perceptual error.
 */
export function findOptimalWindow(
  windows: WindowConfig[],
  dataRange: number,
  targetPoints: number
): WindowConfig

/**
 * Filter windows to those producing reasonable point counts.
 * @param minPoints - Minimum points (default: 0.1 * target)
 * @param maxPoints - Maximum points (default: 5 * target)
 */
export function getValidWindows(
  windows: WindowConfig[],
  dataRange: number,
  targetPoints: number,
  minPoints?: number,
  maxPoints?: number
): WindowConfig[]
```

### `gaps.ts` - Gap Detection

```typescript
/**
 * Detect gaps in data where interpolation should be broken.
 * Returns indices where gaps occur.
 */
export function detectGaps<T>(
  data: T[],
  getX: (d: T) => number,
  threshold: number
): number[]

/**
 * Split data array at gap indices, returning segments.
 */
export function splitAtGaps<T>(
  data: T[],
  gapIndices: number[]
): T[][]
```

---

## React Hooks (`react/`)

### `useAggregation.ts`

```typescript
export interface UseAggregationOptions<T> {
  /** Raw data points */
  data: T[]
  /** X-value accessor */
  getX: (d: T) => number
  /** Metrics to aggregate */
  metrics: string[]
  /** Metric value accessor */
  getValue: (d: T, metric: string) => number | null
  /** Container width in pixels */
  containerWidth: number
  /** Available window configurations */
  windows?: WindowConfig[]
  /** Target pixels per point (default: 4) */
  targetPxPerPoint?: number
  /** Fixed window size (overrides auto-selection) */
  fixedWindowSize?: number
  /** Rolling average window size (0 = disabled) */
  smoothingWindowSize?: number
}

export interface UseAggregationResult {
  /** Aggregated data points */
  aggregated: AggregatedPoint[]
  /** Smoothed data (if smoothing enabled) */
  smoothed: SmoothedPoint<AggregatedPoint>[] | null
  /** Current window config */
  window: WindowConfig
  /** Valid windows for current data range */
  validWindows: WindowConfig[]
  /** Estimated points at current window */
  estimatedPoints: number
}

export function useAggregation<T>(
  options: UseAggregationOptions<T>
): UseAggregationResult
```

### `AggregationControl.tsx`

```typescript
export interface AggregationControlProps {
  /** Current window */
  window: WindowConfig
  /** Available windows */
  validWindows: WindowConfig[]
  /** Callback when window changes */
  onWindowChange: (window: WindowConfig | 'auto') => void
  /** Whether auto mode is active */
  isAuto: boolean
  /** Target px per point options */
  pxOptions?: number[]  // default: [1, 2, 4, 8]
  /** Current px per point (for auto mode) */
  targetPx?: number
  /** Callback when px changes */
  onTargetPxChange?: (px: number) => void
  /** Smoothing window size (0 = disabled) */
  smoothingSize?: number
  /** Callback when smoothing changes */
  onSmoothingChange?: (size: number) => void
  /** Smoothing options */
  smoothingOptions?: number[]  // default: [0, 2, 5, 10, 20]
}

export function AggregationControl(props: AggregationControlProps): JSX.Element
```

---

## Plotly Integration (`plotly/`)

### `traces.ts` - Trace Builders

```typescript
export interface TraceConfig {
  /** Metric key */
  metric: string
  /** Display name */
  name: string
  /** Line color */
  color: string
  /** Show stddev bands */
  showStddev?: boolean
  /** Stddev band opacity (default: 0.3) */
  stddevOpacity?: number
}

export interface BuildTracesOptions {
  /** Aggregated data */
  data: AggregatedPoint[]
  /** Smoothed data (optional) */
  smoothed?: SmoothedPoint<AggregatedPoint>[]
  /** Trace configurations */
  traces: TraceConfig[]
  /** X-axis type */
  xAxisType?: 'date' | 'linear'
  /** Raw line opacity when smoothing enabled (default: 0.5) */
  rawOpacity?: number
}

export interface PlotlyTrace {
  x: (number | string | null)[]
  y: (number | null)[]
  type: 'scatter'
  mode: 'lines'
  name: string
  line?: { color: string; width: number; dash?: string }
  fill?: 'tonexty'
  fillcolor?: string
  showlegend?: boolean
  hovertemplate?: string
}

/**
 * Build Plotly traces for aggregated data.
 *
 * Returns traces in order:
 * 1. Stddev lower bound (hidden, for fill reference)
 * 2. Stddev upper bound (with fill to lower)
 * 3. Raw/aggregated line (thin when smoothing, normal otherwise)
 * 4. Smoothed line (thick, only when smoothing enabled)
 */
export function buildTraces(options: BuildTracesOptions): PlotlyTrace[]
```

### `layout.ts` - Layout Helpers

```typescript
export interface ResponsiveTicksOptions {
  /** Container width */
  width: number
  /** X-axis range [min, max] */
  range: [number, number]
  /** X-axis type */
  type: 'date' | 'linear'
  /** Target pixels per tick (default: 80) */
  pxPerTick?: number
}

/**
 * Generate responsive tick configuration for Plotly layout.
 */
export function getResponsiveTicks(options: ResponsiveTicksOptions): {
  dtick: number
  tickformat?: string
}

/**
 * Create layout with sensible defaults for aggregated data.
 */
export function createLayout(options: {
  title?: string
  xAxisType?: 'date' | 'linear'
  xAxisTitle?: string
  yAxisTitle?: string
  yAxisType?: 'linear' | 'log'
  showLegend?: boolean
  theme?: 'light' | 'dark'
}): Partial<Plotly.Layout>
```

---

## Usage Examples

### APVD Error Plot

```typescript
import { useAggregation, buildTraces, generateStepWindows } from '@rdub/agg-plot'

function ErrorPlot({ errors, stepIdx, containerWidth }) {
  // Generate step-based windows (1, 2, 5, 10, 20, 50, 100, ...)
  const windows = useMemo(
    () => generateStepWindows(errors.length),
    [errors.length]
  )

  // Aggregate errors into windows
  const { aggregated, smoothed, window } = useAggregation({
    data: errors.map((error, i) => ({ step: i, error })),
    getX: d => d.step,
    metrics: ['error'],
    getValue: d => d.error,
    containerWidth,
    windows,
    targetPxPerPoint: 4,
    smoothingWindowSize: 10,  // 10-step rolling average
  })

  // Build Plotly traces
  const traces = buildTraces({
    data: aggregated,
    smoothed,
    traces: [{ metric: 'error', name: 'Error', color: 'red', showStddev: true }],
    xAxisType: 'linear',
  })

  return <Plot data={traces} layout={layout} />
}
```

### Awair Timeseries

```typescript
import { useAggregation, buildTraces, TIME_WINDOWS } from '@rdub/agg-plot'

function AwairChart({ records, containerWidth }) {
  const { aggregated, smoothed, window, validWindows } = useAggregation({
    data: records,
    getX: d => new Date(d.timestamp).getTime(),
    metrics: ['temp', 'humid', 'co2', 'pm25', 'voc'],
    getValue: (d, m) => d[m],
    containerWidth,
    windows: TIME_WINDOWS,
    targetPxPerPoint: 4,
    smoothingWindowSize: smoothingMinutes * 60_000,
  })

  const traces = buildTraces({
    data: aggregated,
    smoothed,
    traces: [
      { metric: 'temp', name: 'Temperature', color: '#ff6b6b', showStddev: true },
      { metric: 'humid', name: 'Humidity', color: '#4ecdc4', showStddev: true },
      { metric: 'co2', name: 'CO₂', color: '#ffe66d', showStddev: true },
      // ...
    ],
    xAxisType: 'date',
  })

  return (
    <>
      <AggregationControl
        window={window}
        validWindows={validWindows}
        onWindowChange={setWindow}
        isAuto={isAutoWindow}
        smoothingSize={smoothingMinutes}
        onSmoothingChange={setSmoothingMinutes}
      />
      <Plot data={traces} layout={layout} />
    </>
  )
}
```

---

## Implementation Plan

### Phase 1: Core Algorithms
1. [ ] Extract `aggregate()` from awair's `aggregateData()`
2. [ ] Extract `rolling()` from awair's `applyRollingAverage()`
3. [ ] Extract window selection logic
4. [ ] Add gap detection utilities
5. [ ] Write unit tests for each

### Phase 2: React Integration
1. [ ] Create `useAggregation` hook
2. [ ] Create `AggregationControl` component
3. [ ] Add container width detection (ResizeObserver)

### Phase 3: Plotly Traces
1. [ ] Implement `buildTraces()` for raw + smoothed + stddev bands
2. [ ] Handle gap splitting for discontinuous bands
3. [ ] Add layout helpers

### Phase 4: Polish
1. [ ] TypeScript strict mode
2. [ ] JSDoc documentation
3. [ ] README with examples
4. [ ] npm publish as `@rdub/agg-plot`

---

## Dependencies

```json
{
  "peerDependencies": {
    "react": ">=17",
    "plotly.js": ">=2",
    "react-plotly.js": ">=2"
  }
}
```

---

## References

- [awair/www source](https://github.com/runsascoded/awair) - Original implementation
- [Plotly.js documentation](https://plotly.com/javascript/)
- [react-plotly.js](https://github.com/plotly/react-plotly.js)
