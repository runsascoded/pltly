/**
 * Window configuration and selection logic.
 *
 * Reference: ~/c/awair/www/src/hooks/useDataAggregation.ts (TIME_WINDOWS, findOptimalWindow)
 */

export interface WindowConfig {
  /** Human-readable label */
  label: string
  /** Size in x-units */
  size: number
}

/** Standard time-based windows (milliseconds) */
export const TIME_WINDOWS: WindowConfig[] = [
  { label: '1m', size: 60_000 },
  { label: '2m', size: 120_000 },
  { label: '3m', size: 180_000 },
  { label: '5m', size: 300_000 },
  { label: '10m', size: 600_000 },
  { label: '15m', size: 900_000 },
  { label: '30m', size: 1_800_000 },
  { label: '1h', size: 3_600_000 },
  { label: '2h', size: 7_200_000 },
  { label: '4h', size: 14_400_000 },
  { label: '6h', size: 21_600_000 },
  { label: '12h', size: 43_200_000 },
  { label: '1d', size: 86_400_000 },
  { label: '2d', size: 172_800_000 },
]

/**
 * Generate step-based windows (1, 2, 5, 10, 20, 50, 100, ...).
 */
export function generateStepWindows(maxSteps: number): WindowConfig[] {
  const windows: WindowConfig[] = []
  const bases = [1, 2, 5]
  let magnitude = 1

  while (magnitude <= maxSteps) {
    for (const base of bases) {
      const size = base * magnitude
      if (size <= maxSteps) {
        windows.push({ label: `${size}`, size })
      }
    }
    magnitude *= 10
  }

  return windows
}

/**
 * Generate log-scale windows. Each window spans equal distance in log-space,
 * producing geometric boundaries in data space.
 *
 * The returned `size` is in log-space units (pass to `aggregate`/`rolling` with `xScale: 'log'`).
 */
export function generateLogWindows(options: {
  /** Maximum x value in data */
  max: number
  /** Minimum x value in data (default: 1, to avoid log(0)) */
  min?: number
  /** Number of windows to generate at each ratio level. Default: generate standard series */
  ratios?: number[]
}): WindowConfig[] {
  const { max, min = 1 } = options
  if (max <= min || min <= 0) return []

  const logRange = Math.log(max / min)
  const windows: WindowConfig[] = []

  // Generate windows with log-space sizes: 0.25, 0.5, 1, 1.5, 2, 3 (in ln units)
  // Corresponding to data-space ratios: ~1.3x, ~1.6x, ~2.7x, ~4.5x, ~7.4x, ~20x
  const logSizes = [0.25, 0.5, Math.LN2, 1, 1.5, 2, 3]

  for (const logSize of logSizes) {
    const nWindows = Math.round(logRange / logSize)
    if (nWindows < 2 || nWindows > 1000) continue
    const ratio = Math.exp(logSize)
    const label = ratio < 10
      ? `${ratio.toFixed(1)}×`
      : `${Math.round(ratio)}×`
    windows.push({ label, size: logSize })
  }

  return windows
}

/**
 * Find optimal window size for target point count.
 * Uses log-space distance to minimize perceptual error.
 */
export function findOptimalWindow(
  windows: WindowConfig[],
  dataRange: number,
  targetPoints: number
): WindowConfig {
  if (windows.length === 0) {
    throw new Error('No windows provided')
  }

  if (dataRange <= 0 || targetPoints <= 0) {
    return windows[0]
  }

  const logTarget = Math.log(targetPoints)

  let bestWindow = windows[0]
  let bestLogDistance = Infinity

  for (const w of windows) {
    const estimatedPoints = dataRange / w.size
    if (estimatedPoints <= 0) continue

    const logDistance = Math.abs(Math.log(estimatedPoints) - logTarget)

    if (logDistance < bestLogDistance) {
      bestLogDistance = logDistance
      bestWindow = w
    }
  }

  return bestWindow
}

/**
 * Filter windows to those producing reasonable point counts.
 */
export function getValidWindows(
  windows: WindowConfig[],
  dataRange: number,
  targetPoints: number,
  minPoints: number = targetPoints * 0.1,
  maxPoints: number = targetPoints * 5
): WindowConfig[] {
  return windows.filter(w => {
    const points = dataRange / w.size
    return points >= minPoints && points <= maxPoints
  })
}
