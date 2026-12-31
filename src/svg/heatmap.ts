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

/** A cell as drawn (`heatmapCells`): its box, in the image's coordinates (absolute in a Scene), its value and color. */
export interface HeatmapCell {
  x: number
  y: number
  width: number
  height: number
  /** Its value (not clamped to the color range). */
  z: number
  /** `rgba(r, g, b, a)`. */
  color: string
}

/** A cell's pixels along one axis, `[start, end)`, from the image's left (top). */
export type HeatmapSpan = [number, number]

/** A heatmap's cells as a bitmap, a pixel a cell, in screen order (left to right, top to bottom: reversed where an
 *  axis runs the other way), RGBA (clear where there's no number). Built when its values, colors or axes' directions
 *  change, not as it moves: a canvas draws it stretched to the cells' places each frame (`drawImage`), so a frame
 *  costs what the screen's pixels do, not the cells. */
export interface HeatmapBitmap {
  width: number
  height: number
  rgba: Uint8ClampedArray
}

/** The most cells a bitmap holds (a canvas's area in Safari); a bigger heatmap's cells are painted one by one */
export const BITMAP_MAX_CELLS = 16_777_216
/** The most columns (rows) a bitmap holds (a canvas's side, in most browsers) */
export const BITMAP_MAX_SIDE = 16_384

/** What plotly paints into its `<image>`, and how: where the image goes (pixels from the axes' offsets), the cells'
 *  bitmap, and where its columns and rows go in the image. */
export interface HeatmapImage {
  x: number
  y: number
  width: number
  height: number
  /** plotly's `'fast'` drawing (`zsmooth: 'fast'`, or evenly spaced cells with no gaps): the bitmap stretched over the
   *  image. */
  fast: boolean
  /** Stretched smoothly (`zsmooth: 'fast'`: plotly leaves the browser's interpolation on), not pixelated. */
  smooth: boolean
  /** Rows (along y) of columns (along x), in data order (the trace's, cleaned). */
  z: readonly (readonly (number | undefined)[])[]
  /** How many columns and rows of cells (the longest row's length, and `z`'s). */
  columns: number
  rows: number
  /** Whether the bitmap's columns (rows) run against the data's. */
  xrev: boolean
  yrev: boolean
  /** The cells as a bitmap; `null` past `BITMAP_MAX_CELLS` / `BITMAP_MAX_SIDE`. */
  bitmap: HeatmapBitmap | null
  /** Without `fast`: each of the bitmap's columns' (rows') pixels, in screen order, gaps left out; `null` where it
   *  isn't drawn (no bound, or nothing left of it). */
  colSpans: (HeatmapSpan | null)[] | null
  rowSpans: (HeatmapSpan | null)[] | null
  /** The same at the cells' own edges, unrounded: for a view that magnifies them (the loupe), where a column under a
   *  pixel wide, which `colSpans` rounds to one or none, keeps its width */
  colExact: (HeatmapSpan | null)[] | null
  rowExact: (HeatmapSpan | null)[] | null
  /** A cell's color, by its value: `rgba(…)`, channels rounded, as plotly's. */
  color: (z: number) => string
}

/** A heatmap's cells as a bitmap, in screen order (`xrev` / `yrev`: its columns (rows) reversed from the data's). */
export function heatmapBitmap(z: readonly (readonly (number | undefined)[])[], n: number, color: (z: number) => ColorArray, xrev: boolean, yrev: boolean): HeatmapBitmap {
  const m = z.length
  const rgba = new Uint8ClampedArray(n * m * 4)
  for (let j = 0; j < m; j++) {
    const row = z[j]
    const r = yrev ? m - 1 - j : j
    for (let i = 0; i < row.length; i++) {
      const v = row[i]
      if (v === undefined) continue
      const [cr, cg, cb, ca] = color(v)
      const o = 4 * (r * n + (xrev ? n - 1 - i : i))
      rgba[o] = cr
      rgba[o + 1] = cg
      rgba[o + 2] = cb
      rgba[o + 3] = round(ca * 255)
    }
  }
  return { width: n, height: m, rgba }
}

/**
 * plotly: heatmap/plot.ts (`zsmooth` false or `'fast'`) — the image's box (at most half a plot past each side, unless
 * `fast`), where its columns and rows go, and the cells' bitmap. `c2p`: calcdata → pixels from the axis's offset
 * (`undefined` where it has none). `color`: z → channels; `colors`: their strings, by z, kept from a layout to the
 * next; `bitmaps`: the bitmap, by the axes' directions, kept the same way (a layout costs the columns and rows, not
 * the cells: a pan lays a heatmap out each frame).
 */
export function heatmapImage(
  calc: HeatmapCalc,
  { color, colors, bitmaps, xgap = 0, ygap = 0, zsmooth = false }: { color: (z: number) => ColorArray, colors?: Map<number, string>, bitmaps?: Map<string, HeatmapBitmap | null>, xgap?: number, ygap?: number, zsmooth?: false | 'fast' },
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
  const key = `${+xrev}${+yrev}`
  let bitmap = bitmaps?.get(key)
  if (bitmap === undefined) {
    bitmap = n * m <= BITMAP_MAX_CELLS && n <= BITMAP_MAX_SIDE && m <= BITMAP_MAX_SIDE ? heatmapBitmap(z, n, color, xrev, yrev) : null
    bitmaps?.set(key, bitmap)
  }
  const image = { x: left, y: top, width: imageWidth, height: imageHeight, fast, smooth: zsmooth === 'fast', z, columns: n, rows: m, xrev, yrev, bitmap, color: rgba }
  if (fast) return { ...image, colSpans: null, rowSpans: null, colExact: null, rowExact: null }
  const constrain = (v: number, hi: number) => min(max(v, 0), hi)
  const xpx = (i: number) => { const p = xa.c2p(x[i]); return p === undefined ? undefined : constrain(round(p - left!), imageWidth) }
  const ypx = (i: number) => { const p = ya.c2p(y[i]); return p === undefined ? undefined : constrain(round(p - top!), imageHeight) }
  const xExact = (i: number) => { const p = xa.c2p(x[i]); return p === undefined ? undefined : constrain(p - left!, right! - left!) }
  const yExact = (i: number) => { const p = ya.c2p(y[i]); return p === undefined ? undefined : constrain(p - top!, bottom! - top!) }
  /** Each column's (row's) pixels in screen order (the data's, reversed with `rev`), less its gap (`gapStart` of it
   *  before the cell), or `null`: without a bound, or nothing left */
  const spans = (count: number, px: (i: number) => number | undefined, rev: boolean, gap: number) => {
    const at = Array.from({ length: count + 1 }, (_, i) => px(i))
    const gapStart = floor(gap / 2)
    const out: (HeatmapSpan | null)[] = new Array(count)
    for (let i = 0; i < count; i++) {
      const [a, b] = rev ? [at[i + 1], at[i]] : [at[i], at[i + 1]]
      const span: HeatmapSpan | null = a === undefined || b === undefined || b - a - gap <= 0 ? null : [a + gapStart, b + gapStart - gap]
      out[rev ? count - 1 - i : i] = span
    }
    return out
  }
  return {
    ...image, colSpans: spans(n, xpx, xrev, xgap), rowSpans: spans(m, ypx, yrev, ygap),
    colExact: spans(n, xExact, xrev, xgap), rowExact: spans(m, yExact, yrev, ygap),
  }
}

type Box = { x: number, y: number, width: number, height: number }

/** The bitmap's columns (rows) a heatmap draws in `view` (its image's coordinates): `[first, end)`, and their
 *  places in the image. `fast`: those in view, and one past each edge (plotly paints a smooth heatmap's edge with
 *  them); else those with a span in it (`exact`: at the cells' own edges, not rounded to pixels). */
export function heatmapSpans(image: HeatmapImage, view: Box, exact = false): { cols: [number, number][], rows: [number, number][], at: { cols: (k: number) => HeatmapSpan, rows: (k: number) => HeatmapSpan } } {
  const { columns: n, rows: m } = image
  if (image.fast) {
    const [xs, ys] = [image.width / n, image.height / m]
    const range = (lo: number, hi: number, s: number, count: number): [number, number][] => {
      const [k0, k1] = [max(0, floor(lo / s) - 1), min(count, ceil(hi / s) + 1)]
      return k1 > k0 ? [[k0, k1]] : []
    }
    return {
      cols: range(view.x - image.x, view.x + view.width - image.x, xs, n),
      rows: range(view.y - image.y, view.y + view.height - image.y, ys, m),
      at: { cols: k => [k * xs, (k + 1) * xs], rows: k => [k * ys, (k + 1) * ys] },
    }
  }
  const runs = (spans: (HeatmapSpan | null)[], lo: number, hi: number) => {
    const out: [number, number][] = []
    spans.forEach((s, k) => {
      if (!s || s[1] <= lo || s[0] >= hi) return
      const last = out[out.length - 1]
      if (last && last[1] === k) last[1] = k + 1
      else out.push([k, k + 1])
    })
    return out
  }
  const [cs, rs] = exact ? [image.colExact!, image.rowExact!] : [image.colSpans!, image.rowSpans!]
  return {
    cols: runs(cs, view.x - image.x, view.x + view.width - image.x),
    rows: runs(rs, view.y - image.y, view.y + view.height - image.y),
    at: { cols: k => cs[k]!, rows: k => rs[k]! },
  }
}

/** A heatmap's cells in `view` (its image's coordinates; `heatmapSpans`, `exact` or not), each with a number, in data
 *  order: what draws them as rects (`sceneToSvg`; and a canvas, one by one, past the bitmap's size). */
export function heatmapCells(image: HeatmapImage, view: Box, exact = false): HeatmapCell[] {
  const { z, xrev, yrev, fast, columns: n, rows: m } = image
  const { cols, rows, at } = heatmapSpans(image, view, exact)
  const inCols = new Uint8Array(n), inRows = new Uint8Array(m)
  for (const [a, b] of cols) inCols.fill(1, a, b)
  for (const [a, b] of rows) inRows.fill(1, a, b)
  const cells: HeatmapCell[] = []
  const sx = image.width / n, sy = image.height / m
  for (let j = 0; j < m; j++) {
    const r = yrev ? m - 1 - j : j
    if (!inRows[r]) continue
    const row = z[j]
    for (let i = 0; i < row.length; i++) {
      const v = row[i]
      const k = xrev ? n - 1 - i : i
      if (v === undefined || !inCols[k]) continue
      if (fast) cells.push({ x: image.x + k * sx, y: image.y + r * sy, width: sx, height: sy, z: v, color: image.color(v) })
      else {
        const [x0, x1] = at.cols(k), [y0, y1] = at.rows(r)
        cells.push({ x: image.x + x0, y: image.y + y0, width: x1 - x0, height: y1 - y0, z: v, color: image.color(v) })
      }
    }
  }
  return cells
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
