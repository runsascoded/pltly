/**
 * `marker.pattern`: hatched bars, as SVG `<pattern>` tiles.
 *
 * Provenance (tripwire rule; paths in the `runsascoded/plotly.js` fork's `src/`):
 * - `components/drawing/index.ts#pattern` (tile sizes, marks, colors), `#singlePointStyle` and
 *   `#getPatternAttr` (per-bar values); `lib/coerce.ts#coercePattern` (defaults).
 * - `components/legend/style.ts#styleBars` (the legend's swatch: the first bar's pattern, smaller).
 */
import { contrast } from '../core/color'

const { PI, min, sqrt } = Math

export type PatternShape = '' | '/' | '\\' | 'x' | '-' | '|' | '+' | '.'

export interface PatternLayout {
  /** `''` (default): a plain fill. An array sets each bar's. */
  shape?: PatternShape | PatternShape[]
  /** Tile size, px (default 8). */
  size?: number | number[]
  /** Share of the area the marks cover (default 0.3). */
  solidity?: number | number[]
  /** `'replace'` (default): marks in `marker.color`, on nothing. `'overlay'`: marks over a
   *  `marker.color` fill. */
  fillmode?: 'replace' | 'overlay'
  /** Marks. Default: `marker.color`, or with `'overlay'` white or `#444`, by contrast. */
  fgcolor?: string | string[]
  /** Behind the marks. Default: nothing, or with `'overlay'` `marker.color`. */
  bgcolor?: string | string[]
  /** Default 1, or 0.5 with `'overlay'`. */
  fgopacity?: number
}

export interface PatternScene {
  /** Tile size, before `scale`. */
  width: number
  height: number
  /** A tile corner, px. */
  x: number
  y: number
  scale: number
  bg: string | null
  color: string
  opacity: number
  mark: { d: string, strokeWidth: number } | { cx: number, cy: number, r: number }
}

/** plotly: drawing/index.ts#pattern — one tile's size and marks. */
function tile(shape: Exclude<PatternShape, ''>, size: number, solidity: number): Pick<PatternScene, 'width' | 'height' | 'mark'> {
  const s = shape === '/' || shape === '\\' || shape === 'x' ? size * sqrt(2) : size
  const square = (mark: PatternScene['mark']) => ({ width: s, height: s, mark })
  const up = `M${-s / 4},${s / 4}l${s / 2},${-s / 2}M0,${s}L${s},0M${s / 4 * 3},${s / 4 * 5}l${s / 2},${-s / 2}`
  const down = `M${s / 4 * 3},${-s / 4}l${s / 2},${s / 2}M0,0L${s},${s}M${-s / 4},${s / 4 * 3}l${s / 2},${s / 2}`
  const vertical = `M${s / 2},0L${s / 2},${s}`
  const horizontal = `M0,${s / 2}L${s},${s / 2}`
  // (two crossing lines cover their intersection once)
  const crossed = size - size * sqrt(1 - solidity)
  switch (shape) {
    case '/': return square({ d: up, strokeWidth: solidity * size })
    case '\\': return square({ d: down, strokeWidth: solidity * size })
    case 'x': return square({ d: up + down, strokeWidth: crossed })
    case '|': return square({ d: vertical, strokeWidth: solidity * size })
    case '-': return square({ d: horizontal, strokeWidth: solidity * size })
    case '+': return square({ d: vertical + horizontal, strokeWidth: crossed })
    case '.': {
      // past π/4 the dots overlap, up to covering the tile
      const r = solidity < PI / 4
        ? sqrt(solidity * size * size / PI)
        : size / 2 + (size / sqrt(2) - size / 2) * (solidity - PI / 4) / (1 - PI / 4)
      return square({ cx: s / 2, cy: s / 2, r })
    }
  }
}

/**
 * Bar `i`'s pattern, or `null` for a plain fill. `origin` is where plotly's tiles start: the plot
 * area's corner for bars, the swatch's center for the legend (`legend: true`: capped size, 80% scale).
 */
export function patternScene(
  p: PatternLayout | undefined,
  i: number,
  color: string | string[],
  origin: { x: number, y: number },
  { legend = false }: { legend?: boolean } = {},
): PatternScene | null {
  const at = <T,>(v: T | T[], dflt: T): T => Array.isArray(v) ? (i < v.length ? v[i] : dflt) : v
  const shape = at<PatternShape>(p?.shape ?? '', '')
  if (!p || !shape) return null
  const overlay = p.fillmode === 'overlay'
  let bg: string | null
  let fg: string
  if (Array.isArray(color)) {
    // plotly: with per-bar colors, those win over `bgcolor` / `fgcolor`
    bg = overlay ? color[i] : null
    fg = overlay ? contrast(color[i]) : color[i]
  } else {
    bg = at<string | null>(p.bgcolor ?? (overlay ? color : null), null)
    fg = at(p.fgcolor ?? (overlay ? contrast(bg ?? color) : color), color)
  }
  const size = legend ? (Array.isArray(p.size) ? 8 : min(p.size ?? 8, 10)) : at(p.size ?? 8, 8)
  const solidity = legend && Array.isArray(p.solidity) ? 0.5 : at(p.solidity ?? 0.3, 0.3)
  return {
    ...tile(shape, size, solidity),
    ...origin,
    scale: legend ? 0.8 : 1,
    bg,
    color: fg,
    opacity: p.fgopacity ?? (overlay ? 0.5 : 1),
  }
}
