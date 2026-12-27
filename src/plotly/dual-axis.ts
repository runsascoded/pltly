/** Nice number sequence within a decade: 1, 2, 2.5, 5 */
const NICE_STEPS = [1, 2, 2.5, 5]

/**
 * Find the smallest "nice number" (from 1-2-2.5-5 × 10^k) that is >= x.
 * Returns 0 for non-positive inputs.
 */
function ceilNice(x: number): number {
  if (x <= 0) return 0
  const pow = Math.floor(Math.log10(x))
  const base = Math.pow(10, pow)
  const normalized = x / base // in [1, 10)
  for (const step of NICE_STEPS) {
    if (step >= normalized - 1e-10) return step * base
  }
  // normalized > 5 → next decade
  return 10 * base
}

/** Tick density specification: either pixel-based or explicit count */
export type TickDensity =
  | { pxPerTick: { min: number; max: number } }
  | { nticks: { min: number; max: number } }

export interface AlignDualAxesOptions {
  /** Data range for left (y) axis: [min, max] */
  range1: [number, number]
  /** Data range for right (y2) axis: [min, max] */
  range2: [number, number]
  /** Tick density: pixel-based or explicit count range. Default: nticks 4–8 */
  density?: TickDensity
  /** Plot area height in px (required when using pxPerTick density) */
  height?: number
  /** @deprecated Use `density: { nticks: { min, max } }` instead */
  minTicks?: number
  /** @deprecated Use `density: { nticks: { min, max } }` instead */
  maxTicks?: number
  /** If true, force each axis to include 0 in its range. Default: true */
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

interface AxisCandidate {
  dtick: number
  lo: number
  hi: number
  waste: number
}

/**
 * For a given axis data range and tick count N, find the best nice dtick.
 * Returns the candidate with minimal waste, or null if impossible.
 */
function bestCandidateForN(
  min: number,
  max: number,
  span: number,
  n: number,
  includeZero: boolean,
): AxisCandidate | null {
  if (n <= 0 || span <= 0) return null

  // Smallest nice dtick that can cover the span in n intervals
  const minDtick = ceilNice(span / n)
  if (minDtick <= 0) return null

  // Also try the next few nice numbers up, since a slightly larger dtick
  // might produce a better-aligned range
  const candidates: number[] = [minDtick]
  // Generate a few nice numbers above minDtick
  const pow = Math.floor(Math.log10(minDtick))
  const base = Math.pow(10, pow)
  for (const step of NICE_STEPS) {
    const v = step * base
    if (v > minDtick && v <= minDtick * 2.5) candidates.push(v)
  }
  const base10 = base * 10
  for (const step of NICE_STEPS) {
    const v = step * base10
    if (v > minDtick && v <= minDtick * 2.5) candidates.push(v)
  }

  let best: AxisCandidate | null = null

  for (const dtick of candidates) {
    let lo = Math.floor(min / dtick) * dtick
    let hi = lo + n * dtick

    // Ensure range covers data
    if (hi < max - dtick * 1e-10) continue

    // Include zero if requested
    if (includeZero) {
      if (min >= 0 && lo > 0) lo = 0
      if (max <= 0 && hi < 0) hi = 0
      // Recompute if we shifted lo
      if (min >= 0 && lo === 0) {
        hi = n * dtick
        if (hi < max - dtick * 1e-10) continue
      }
    }

    const waste = (hi - max) + (min - lo)
    if (!best || waste < best.waste) {
      best = { dtick, lo, hi, waste }
    }
  }

  return best
}

/** Resolve tick count range from density config, deprecated params, or defaults */
function resolveTickRange(options: AlignDualAxesOptions): { minN: number; maxN: number } {
  const { density, height, minTicks, maxTicks } = options

  if (density) {
    if ('pxPerTick' in density) {
      if (!height || height <= 0) {
        console.warn('[pltly] alignDualAxes: pxPerTick density requires height, falling back to nticks 4–8')
        return { minN: 4, maxN: 8 }
      }
      const minN = Math.max(2, Math.floor(height / density.pxPerTick.max))
      const maxN = Math.max(minN, Math.ceil(height / density.pxPerTick.min))
      return { minN, maxN }
    }
    return { minN: density.nticks.min, maxN: density.nticks.max }
  }

  // BC: deprecated minTicks/maxTicks
  return { minN: minTicks ?? 4, maxN: maxTicks ?? 8 }
}

/**
 * Compute aligned `dtick` + `range` for two y-axes so they share the same
 * number of gridlines. Both axes use "round number" tick intervals from the
 * 1-2-2.5-5 family.
 *
 * Returns `null` if no good alignment is found (caller should fall back to
 * Plotly defaults).
 *
 * Either backend draws the result. On the SVG backend, `yaxis2: { tickmode: 'sync', syncround: true }` does
 * much the same from the layout alone: `y` keeps its own ticks and only `y2`'s range stretches, refitted to the
 * plot's height on every layout.
 */
export function alignDualAxes(options: AlignDualAxesOptions): DualAxisAlignment | null {
  try {
    const {
      range1,
      range2,
      includeZero = true,
    } = options
    const { minN: minTicks, maxN: maxTicks } = resolveTickRange(options)

    const [min1, max1] = range1
    const [min2, max2] = range2
    const span1 = max1 - min1
    const span2 = max2 - min2

    if (span1 <= 0 || span2 <= 0 || !isFinite(span1) || !isFinite(span2)) {
      return null
    }

    let bestScore = Infinity
    let bestResult: DualAxisAlignment | null = null

    for (let n = minTicks; n <= maxTicks; n++) {
      const c1 = bestCandidateForN(min1, max1, span1, n, includeZero)
      const c2 = bestCandidateForN(min2, max2, span2, n, includeZero)
      if (!c1 || !c2) continue

      // Score: relative waste on each axis (fraction of span that's padding)
      const score = c1.waste / span1 + c2.waste / span2

      if (score < bestScore) {
        bestScore = score
        bestResult = {
          yaxis: { range: [c1.lo, c1.hi], dtick: c1.dtick },
          yaxis2: { range: [c2.lo, c2.hi], dtick: c2.dtick },
          tickCount: n,
        }
      }
    }

    if (!bestResult) {
      console.warn('[pltly] alignDualAxes: no suitable aligned tick set found, falling back to Plotly defaults')
    }

    return bestResult
  } catch (e) {
    console.warn('[pltly] alignDualAxes: unexpected error, falling back to Plotly defaults', e)
    return null
  }
}
