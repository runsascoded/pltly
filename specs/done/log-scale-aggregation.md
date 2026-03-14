# Log-Scale Aggregation Support

## Problem

Currently, `@rdub/agg-plot` aggregates data using fixed-size windows in linear space. This works well for linear X-axes, but produces distorted results when the data is displayed on a logarithmic X-axis:

- Early windows (e.g., steps 0-50, 50-100) appear huge in log space
- Late windows appear tiny
- Stddev bands look triangular/wedge-shaped instead of uniform

The current workaround in consumers (e.g., APVD) is to disable aggregation for log X-axis and use simple log-spaced point sampling, which loses the statistical benefits (mean, stddev, smoothing).

## Proposed Solution

Add `xScale: 'linear' | 'log'` option to aggregation functions. When `xScale: 'log'`:

1. **Window boundaries are geometric** instead of arithmetic
2. **Each window spans equal distance in log-space**
3. **Smoothing windows are also log-aware**

### Window Generation

For linear scale (current):
```
windows: [0, w), [w, 2w), [2w, 3w), [3w, 4w), ...
```

For log scale:
```
windows: [1, r), [r, r²), [r², r³), [r³, r⁴), ...
where r = exp(windowSize) in log-space
```

Or equivalently, transform to log-space, bucket linearly, transform back:
```typescript
const logX = Math.log(x)
const bucket = Math.floor(logX / logWindowSize)
const windowStart = Math.exp(bucket * logWindowSize)
const windowEnd = Math.exp((bucket + 1) * logWindowSize)
```

### API Changes

#### `aggregate()` / `useAggregation()`

```typescript
interface AggregateOptions<T> {
  // ... existing options
  /** X-axis scale for window boundaries (default: 'linear') */
  xScale?: 'linear' | 'log'
}
```

#### `generateStepWindows()` → `generateWindows()`

Add log-scale window generation:

```typescript
interface GenerateWindowsOptions {
  max: number
  scale?: 'linear' | 'log'
  /** For log scale: ratio between adjacent windows (default: 2) */
  logRatio?: number
  /** For log scale: minimum x value (default: 1, to avoid log(0)) */
  logMin?: number
}

function generateWindows(options: GenerateWindowsOptions): WindowConfig[]

// Linear: [1, 2, 5, 10, 20, 50, 100, ...]
// Log with ratio=2: [1-2, 2-4, 4-8, 8-16, ...] labeled as "2x", "4x", etc.
```

#### `rolling()`

Log-aware smoothing:

```typescript
interface RollingOptions<T> {
  // ... existing options
  /** X-axis scale for window boundaries (default: 'linear') */
  xScale?: 'linear' | 'log'
}
```

For log scale, the rolling window is defined as a multiplicative range:
- Linear: `[x - halfWindow, x + halfWindow]`
- Log: `[x / sqrtWindowRatio, x * sqrtWindowRatio]`

### New Hook: `useLogAggregation()`

Convenience hook that wraps `useAggregation` with log-scale defaults:

```typescript
function useLogAggregation<T>(options: {
  data: T[]
  getX: (d: T) => number
  metrics: string[]
  getValue: (d: T, metric: string) => number | null
  containerWidth: number
  /** Ratio between adjacent windows (default: 1.5) */
  windowRatio?: number
  /** Minimum x value (default: 1) */
  minX?: number
  // ... other options
}): UseAggregationResult
```

## Implementation Notes

### Handling x=0

Log scale cannot include x=0. Options:
1. Filter out x=0 points (with warning)
2. Require `minX` parameter
3. Auto-detect: use smallest positive x value as minimum

Recommend option 3 with ability to override via `minX`.

### Window Labels

For log-scale windows, labels should indicate the geometric nature:
- `"1-2"`, `"2-4"`, `"4-8"` (range format)
- Or `"2x"`, `"4x"`, `"8x"` (multiplier format, showing window center or end)

### Compatibility

- `buildTraces()` should work unchanged (it just reads aggregated points)
- `AggregationControl` may need UI updates to show log-scale window options appropriately

## Use Cases

1. **Training loss curves** (APVD, ML training): Steps 1-1M, want to see early rapid descent and late fine-tuning equally
2. **Time series with exponential growth**: Population, compound interest, viral spread
3. **Frequency analysis**: Audio spectra, signal processing
4. **Any data naturally viewed on log scale**

## Priority

Medium - current workaround (disable aggregation for log X-axis) is functional but loses stddev bands and smoothing benefits.

## Related

- APVD ErrorPlot currently uses log-spaced downsampling as workaround
- Could also consider log Y-axis implications (less common need for aggregation changes)
