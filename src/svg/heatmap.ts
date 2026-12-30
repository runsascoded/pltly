/**
 * `heatmap` cells (plotly `traces/heatmap/`): the z grid cleaned (`clean_2d_array.ts`), the cells' bounds
 * (`make_bound_array.ts`, `calc.ts`), the image plotly paints them into (`plot.ts`), and the cell under the pointer
 * (`hover.ts`). Values are plotly's calcdata units (`c`): the data on log axes, ms on date axes, an index on category
 * axes.
 */
import type { AxisType } from './ticks'
import type { ColorArray } from './colorscale'

const { abs, ceil, floor, max, min, round, sqrt } = Math

const isNum = (v: unknown): v is number => typeof v === 'number' && isFinite(v)

/** fast-isnumeric: finite numbers, and strings that read as one. */
const isNumeric = (v: unknown) => isNum(v) || (typeof v === 'string' && v.trim() !== '' && isFinite(Number(v)))

/** One axis, as a heatmap reads it. */
export interface HeatmapAxis {
  type: AxisType
  /** Data → calcdata (`ax.d2c`; plotly's `makeCalcdata`). */
  d2c: (v: unknown) => number | undefined
  /** Category axes: the axis's categories, in order (plotly `ax._categories`). */
  categories: string[] | null
}

export interface HeatmapInput {
  z: readonly (readonly unknown[])[]
  x?: readonly unknown[]
  y?: readonly unknown[]
  x0?: unknown
  dx?: number
  y0?: unknown
  dy?: number
  transpose?: boolean
}

export interface HeatmapCalc {
  /** Rows (along y) of columns (along x); `undefined` where there's no number. */
  z: (number | undefined)[][]
  /** The cells' bounds along x (one more than the columns), calcdata units. */
  x: number[]
  y: number[]
  /** The cells' centers, when `x` gave them (plotly `xCenter`). */
  xc: number[] | null
  yc: number[] | null
  /** Whether both axes are linear and the bounds evenly spaced (plotly `trace._islinear`). */
  islinear: boolean
}

/** plotly: heatmap/clean_2d_array.ts — numbers (or `undefined`), transposed, and on category axes one column (row) per
 *  category, in the axis's order (the trace's `x` (`y`) names its columns (rows)). */
export function clean2dArray(zOld: readonly (readonly unknown[])[], input: HeatmapInput, xa: HeatmapAxis, ya: HeatmapAxis): (number | undefined)[][] {
  const clean = (v: unknown) => isNumeric(v) ? +(v as number) : undefined
  const transpose = !!input.transpose
  const old2new = transpose
    ? (i: number, j: number) => (zOld[j] ?? [])[i]
    : (i: number, j: number) => (zOld[i] ?? [])[j]
  const mapping = (ax: HeatmapAxis, own: readonly unknown[] | undefined) => {
    if (ax.type !== 'category' || !own?.length || !ax.categories) return (i: number) => i
    const at = new Map<string, number>()
    own.forEach((c, i) => at.set(String(c), i))
    const cats = ax.categories
    return (i: number) => at.get(cats[i]) ?? -1
  }
  const xMap = mapping(xa, input.x)
  const yMap = mapping(ya, input.y)
  let rowlen = transpose ? max(0, ...zOld.map(r => r.length)) : zOld.length
  if (ya.type === 'category' && ya.categories) rowlen = ya.categories.length
  const out: (number | undefined)[][] = new Array(rowlen)
  for (let i = 0; i < rowlen; i++) {
    const collen = xa.type === 'category' && xa.categories ? xa.categories.length : transpose ? zOld.length : (zOld[i]?.length ?? 0)
    const row: (number | undefined)[] = new Array(collen)
    for (let j = 0; j < collen; j++) {
      const yi = yMap(i), xj = xMap(j)
      row[j] = yi < 0 || xj < 0 ? undefined : clean(old2new(yi, xj))
    }
    out[i] = row
  }
  return out
}

/** plotly: heatmap/xyz_defaults.ts#isValidZ — rows of arrays, one not empty, and a number in them (else the trace is
 *  hidden). */
export function isValidZ(z: readonly unknown[] | undefined): boolean {
  if (!Array.isArray(z) || !z.length) return false
  let filled = false
  let number = false
  for (const row of z) {
    if (!Array.isArray(row)) return false
    if (row.length) filled = true
    if (!number && row.some(isNumeric)) number = true
  }
  return filled && number
}

/**
 * plotly: heatmap/make_bound_array.ts — `numbricks + 1` cell bounds: from centers (`arrayIn`, extended past the ends by
 * half a step; on log axes, geometrically), or bounds as given (one more value than cells), or every `dv` from `v0`
 * (also on category axes, from 0).
 */
export function makeBoundArray(arrayIn: readonly number[] | null, v0In: number | undefined, dvIn: number | undefined, numbricks: number, type: AxisType): number[] {
  const out: number[] = []
  if (arrayIn && arrayIn.length > 1 && type !== 'category') {
    const len = arrayIn.length
    if (len <= numbricks) {
      if (numbricks === 1) return type === 'log' ? [0.5 * arrayIn[0], 2 * arrayIn[0]] : [arrayIn[0] - 0.5, arrayIn[0] + 0.5]
      if (type === 'log') {
        out.push(arrayIn[0] ** 1.5 / arrayIn[1] ** 0.5)
        for (let i = 1; i < len; i++) out.push(sqrt(arrayIn[i - 1] * arrayIn[i]))
        out.push(arrayIn[len - 1] ** 1.5 / arrayIn[len - 2] ** 0.5)
      } else {
        out.push(1.5 * arrayIn[0] - 0.5 * arrayIn[1])
        for (let i = 1; i < len; i++) out.push((arrayIn[i - 1] + arrayIn[i]) * 0.5)
        out.push(1.5 * arrayIn[len - 1] - 0.5 * arrayIn[len - 2])
      }
      if (len < numbricks) {
        let last = out[out.length - 1]
        if (type === 'log') {
          const delta = last / out[out.length - 2]
          for (let i = len; i < numbricks; i++) out.push(last *= delta)
        } else {
          const delta = last - out[out.length - 2]
          for (let i = len; i < numbricks; i++) out.push(last += delta)
        }
      }
      return out
    }
    return arrayIn.slice(0, numbricks + 1)
  }
  const v0 = arrayIn && arrayIn.length === 1 ? arrayIn[0] : v0In ?? 0
  const dv = dvIn || 1
  for (let i = -0.5; i < numbricks; i++) out.push(v0 + dv * i)
  return out
}

/** plotly: heatmap/calc.ts#scaleIsLinear — evenly spaced, to 1% of the mean step. */
function scaleIsLinear(s: readonly number[]): boolean {
  if (s.length < 2) return true
  const avg = (s[s.length - 1] - s[0]) / (s.length - 1)
  const maxErr = abs(avg / 100)
  for (let i = 0; i < s.length - 1; i++) {
    if (abs(s[i + 1] - s[i] - avg) > maxErr) return false
  }
  return true
}

/** plotly: heatmap/calc.ts (a 2D `z`; no gap filling, no period alignment, no range breaks). */
export function heatmapCalc(input: HeatmapInput, xa: HeatmapAxis, ya: HeatmapAxis): HeatmapCalc {
  const coords = (ax: HeatmapAxis, v: readonly unknown[] | undefined) => v ? v.map(d => ax.d2c(d) ?? NaN) : []
  const xIn = coords(xa, input.x)
  const yIn = coords(ya, input.y)
  const z = clean2dArray(input.z, input, xa, ya)
  const xlen = max(0, ...z.map(r => r.length))
  // plotly: `x0` / `y0` go through `d2c` on log axes, `r2c` on others (the same here)
  const start = (ax: HeatmapAxis, v: unknown) => v === undefined ? undefined : ax.d2c(v) ?? 0
  const x = makeBoundArray(xIn.length ? xIn : null, start(xa, input.x0), input.dx, xlen, xa.type)
  const y = makeBoundArray(yIn.length ? yIn : null, start(ya, input.y0), input.dy, z.length, ya.type)
  const islinear = xa.type !== 'log' && ya.type !== 'log' && scaleIsLinear(xIn) && scaleIsLinear(yIn)
  return {
    z,
    x,
    y,
    xc: xIn.length && xIn.length === x.length - 1 ? xIn : null,
    yc: yIn.length && yIn.length === y.length - 1 ? yIn : null,
    islinear,
  }
}

/** A painted cell, in the image's pixels: `[x0, y0)` to `[x1, y1)`. */
export interface HeatmapCell {
  x0: number
  y0: number
  x1: number
  y1: number
  /** Its value (not clamped to the color range). */
  z: number
  /** `rgba(r, g, b, a)`. */
  color: string
}

/** What plotly paints into its `<image>`: where the image goes (pixels from the axes' offsets), its own pixel size,
 *  and the cells. */
export interface HeatmapImage {
  x: number
  y: number
  width: number
  height: number
  /** The image's pixels: one per cell when `fast`, else one per screen pixel. */
  pxWidth: number
  pxHeight: number
  /** plotly's `'fast'` drawing (`zsmooth: 'fast'`, or evenly spaced cells with no gaps): a pixel a cell, stretched. */
  fast: boolean
  /** Stretched smoothly (`zsmooth: 'fast'`: plotly leaves the browser's interpolation on), not pixelated. */
  smooth: boolean
  cells: HeatmapCell[]
}

/**
 * plotly: heatmap/plot.ts (`zsmooth` false or `'fast'`) — the image's box (at most half a plot past each side, unless
 * `fast`) and its cells. `c2p`: calcdata → pixels from the axis's offset (`undefined` where it has none). `color`: z →
 * channels (rounded here, as plotly's); `colors`: their strings, by z, kept from a layout to the next. Only the cells in view are painted (with `'fast'`, a cell past each edge, for
 * its smoothing): plotly paints the rest for its pans to show, where ours lay the cells out again, so a heatmap much
 * wider than its view (a pan's room) costs what its view does.
 */
export function heatmapImage(
  calc: HeatmapCalc,
  { color, colors, xgap = 0, ygap = 0, zsmooth = false }: { color: (z: number) => ColorArray, colors?: Map<number, string>, xgap?: number, ygap?: number, zsmooth?: false | 'fast' },
  xa: { c2p: (v: number) => number | undefined, length: number },
  ya: { c2p: (v: number) => number | undefined, length: number },
): HeatmapImage | null {
  const { z, x, y } = calc
  const m = z.length
  const n = max(0, ...z.map(r => r.length))
  if (!m || !n) return null
  let left: number | undefined, right: number | undefined, top: number | undefined, bottom: number | undefined
  for (let i = 0; left === undefined && i < x.length - 1; i++) left = xa.c2p(x[i])
  for (let i = x.length - 1; right === undefined && i > 0; i--) right = xa.c2p(x[i])
  for (let i = 0; top === undefined && i < y.length - 1; i++) top = ya.c2p(y[i])
  for (let i = y.length - 1; bottom === undefined && i > 0; i--) bottom = ya.c2p(y[i])
  if (left === undefined || right === undefined || top === undefined || bottom === undefined) return null
  let xrev = false, yrev = false
  if (right < left) { [left, right] = [right, left]; xrev = true }
  if (bottom < top) { [top, bottom] = [bottom, top]; yrev = true }
  const fast = zsmooth === 'fast' || (calc.islinear && xgap === 0 && ygap === 0)
  if (!fast) {
    left = max(-0.5 * xa.length, left)
    right = min(1.5 * xa.length, right)
    top = max(-0.5 * ya.length, top)
    bottom = min(1.5 * ya.length, bottom)
  }
  const imageWidth = round(right - left)
  const imageHeight = round(bottom - top)
  if (left >= xa.length || right <= 0 || top >= ya.length || bottom <= 0) return null
  const rgba = (v: number) => {
    let s = colors?.get(v)
    if (s === undefined) {
      const [r, g, b, a] = color(v)
      s = `rgba(${round(r)},${round(g)},${round(b)},${a})`
      colors?.set(v, s)
    }
    return s
  }
  const cells: HeatmapCell[] = []
  if (fast) {
    // (the pixels in view, and one past each edge)
    const [xs, ys] = [(right - left) / n, (bottom - top) / m]
    const [px0, px1] = [floor(-left / xs) - 1, ceil((xa.length - left) / xs) + 1]
    const [py0, py1] = [floor(-top / ys) - 1, ceil((ya.length - top) / ys) + 1]
    for (let j = 0; j < m; j++) {
      const row = z[j]
      const py = yrev ? m - 1 - j : j
      if (py < py0 || py >= py1) continue
      for (let i = 0; i < n; i++) {
        const v = row[i]
        if (v === undefined) continue
        const px = xrev ? n - 1 - i : i
        if (px < px0 || px >= px1) continue
        cells.push({ x0: px, y0: py, x1: px + 1, y1: py + 1, z: v, color: rgba(v) })
      }
    }
    return { x: left, y: top, width: imageWidth, height: imageHeight, pxWidth: n, pxHeight: m, fast, smooth: zsmooth === 'fast', cells }
  }
  const constrain = (v: number, hi: number) => min(max(v, 0), hi)
  const xpx = (i: number) => { const p = xa.c2p(x[i]); return p === undefined ? undefined : constrain(round(p - left!), imageWidth) }
  const ypx = (i: number) => { const p = ya.c2p(y[i]); return p === undefined ? undefined : constrain(round(p - top!), imageHeight) }
  const xGapLeft = floor(xgap / 2)
  const yGapTop = floor(ygap / 2)
  /** Each column's (row's) pixels, `[start, end)` (each bound's, from the reversed side when the axis is), in view
   *  (`[-offset, length - offset)` of the image: the axis), or `null`: off it, zero-wide, or without a bound */
  const spans = (count: number, px: (i: number) => number | undefined, rev: boolean, offset: number, length: number) => {
    const at = Array.from({ length: count + 1 }, (_, i) => px(i))
    return Array.from({ length: count }, (_, i): [number, number] | null => {
      const [a, b] = rev ? [at[i + 1], at[i]] : [at[i], at[i + 1]]
      return a === undefined || b === undefined || a === b || max(a, b) <= -offset || min(a, b) >= length - offset ? null : [a, b]
    })
  }
  const cols = spans(n, xpx, xrev, left, xa.length)
  const rows = spans(m, ypx, yrev, top, ya.length)
  for (let j = 0; j < m; j++) {
    const yb = rows[j]
    if (!yb) continue
    const row = z[j]
    for (let i = 0; i < n; i++) {
      const xb = cols[i]
      if (!xb) continue
      const v = row[i]
      if (v === undefined) continue
      const x0 = xb[0] + xGapLeft
      const y0 = yb[0] + yGapTop
      cells.push({ x0, y0, x1: x0 + xb[1] - xb[0] - xgap, y1: y0 + yb[1] - yb[0] - ygap, z: v, color: rgba(v) })
    }
  }
  return { x: left, y: top, width: imageWidth, height: imageHeight, pxWidth: imageWidth, pxHeight: imageHeight, fast, smooth: false, cells }
}

/** plotly: lib/search.ts#findBin (bounds, increasing or decreasing; nudged by 1e-9 of a mean bin) — the bin holding
 *  `v`, `-1` before the first. */
function findBin(v: number, bins: readonly number[]): number {
  const n = bins.length
  const binSize = n > 1 ? (bins[n - 1] - bins[0]) / (n - 1) : 1
  const test = binSize >= 0 ? (a: number, b: number) => a <= b : (a: number, b: number) => a > b
  const val = v + binSize * 1e-9 * (binSize >= 0 ? 1 : -1)
  let n1 = 0, n2 = n
  while (n1 < n2) {
    const mid = floor((n1 + n2) / 2)
    if (test(bins[mid], val)) n1 = mid + 1
    else n2 = mid
  }
  return n1 - 1
}

/** plotly: heatmap/hover.ts — the cell under `(xval, yval)` (calcdata units), `[row, column]`, or `null` outside the
 *  cells. */
export function heatmapCell(calc: HeatmapCalc, xval: number, yval: number): [number, number] | null {
  const { x, y } = calc
  const inbox = (v0: number, v1: number) => v0 * v1 < 0 || v0 === 0
  if (!inbox(xval - x[0], xval - x[x.length - 1]) || !inbox(yval - y[0], yval - y[y.length - 1])) return null
  const nx = max(0, min(x.length - 2, findBin(xval, x)))
  const ny = max(0, min(y.length - 2, findBin(yval, y)))
  return [ny, nx]
}
