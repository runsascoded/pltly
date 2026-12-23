/** plotly drawing/symbol_defs.ts: the marker symbols drawn here (by name; not plotly's numbers, `-open` / `-dot`). */
export type MarkerSymbol =
  | 'circle' | 'square' | 'diamond' | 'cross' | 'x'
  | 'triangle-up' | 'triangle-down' | 'triangle-left' | 'triangle-right'
  | 'star' | 'line-ns' | 'line-ew'

const { round: mathRound, sqrt } = Math

/** d3's `round(v, 2)`. */
const round = (v: number) => mathRound(v * 100) / 100

/** Each symbol's path around (0, 0) for radius `r`, as plotly builds it. */
const PATHS: Record<Exclude<MarkerSymbol, 'circle'>, (r: number) => string> = {
  square: r => {
    const rs = round(r)
    return `M${rs},${rs}H-${rs}V-${rs}H${rs}Z`
  },
  diamond: r => {
    const rd = round(r * 1.3)
    return `M${rd},0L0,${rd}L-${rd},0L0,-${rd}Z`
  },
  cross: r => {
    const rc = round(r * 0.4)
    const rc2 = round(r * 1.2)
    return `M${rc2},${rc}H${rc}V${rc2}H-${rc}V${rc}H-${rc2}V-${rc}H-${rc}V-${rc2}H${rc}V-${rc}H${rc2}Z`
  },
  x: r => {
    const rx = round(r * 0.8 / sqrt(2))
    const ne = `l${rx},${rx}`
    const se = `l${rx},-${rx}`
    const sw = `l-${rx},-${rx}`
    const nw = `l-${rx},${rx}`
    return `M0,${rx}${ne}${se}${sw}${se}${sw}${nw}${sw}${nw}${ne}${nw}${ne}Z`
  },
  'triangle-up': r => {
    const [rt, r2, rs] = triangle(r)
    return `M-${rt},${r2}H${rt}L0,-${rs}Z`
  },
  'triangle-down': r => {
    const [rt, r2, rs] = triangle(r)
    return `M-${rt},-${r2}H${rt}L0,${rs}Z`
  },
  'triangle-left': r => {
    const [rt, r2, rs] = triangle(r)
    return `M${r2},-${rt}V${rt}L-${rs},0Z`
  },
  'triangle-right': r => {
    const [rt, r2, rs] = triangle(r)
    return `M-${r2},-${rt}V${rt}L${rs},0Z`
  },
  star: r => {
    const rs = r * 1.4
    const x1 = round(rs * 0.225)
    const x2 = round(rs * 0.951)
    const x3 = round(rs * 0.363)
    const x4 = round(rs * 0.588)
    const y0 = round(-rs)
    const y1 = round(rs * -0.309)
    const y3 = round(rs * 0.118)
    const y4 = round(rs * 0.809)
    const y5 = round(rs * 0.382)
    return `M${x1},${y1}H${x2}L${x3},${y3}L${x4},${y4}L0,${y5}L-${x4},${y4}L-${x3},${y3}L-${x2},${y1}H-${x1}L0,${y0}Z`
  },
  // plotly's `needLine` / `noFill` symbols: only `marker.line`'s stroke shows
  'line-ns': r => {
    const rc = round(r * 1.4)
    return `M0,${rc}V-${rc}`
  },
  'line-ew': r => {
    const rc = round(r * 1.4)
    return `M${rc},0H-${rc}`
  },
}

/** A triangle's half-base, half-height below center, and height above it. */
function triangle(r: number): [number, number, number] {
  return [round(r * 2 / sqrt(3)), round(r / 2), round(r)]
}

export const MARKER_SYMBOLS: readonly MarkerSymbol[] = ['circle', ...Object.keys(PATHS) as Exclude<MarkerSymbol, 'circle'>[]]

/** The symbol's path around (0, 0) for radius `r` (plotly's, rounded as d3's `round(v, 2)`); `null` for a circle,
 *  drawn as a `<circle>`. The line symbols take only `marker.line`'s stroke (their fill covers nothing). */
export function symbolPath(symbol: MarkerSymbol, r: number): string | null {
  return symbol === 'circle' ? null : PATHS[symbol](r)
}
