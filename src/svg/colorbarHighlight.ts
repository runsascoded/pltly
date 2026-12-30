/**
 * `colorbar.highlight` (pltly's): a value v on a heatmap's colorbar picks out its cells: those near v, at or above it,
 * or at or below it. Cells match by their color's value (z clamped to the color range), as they're colored. Outside
 * the `heatmap` module: `<SvgPlot>` draws the highlight.
 */

const { max, min } = Math

export type ColorbarHighlightMode = 'near' | 'above' | 'below'

/** A colorbar's highlight: which cells a value picks, and `'near'`'s half-width (a fraction of the color range) */
export interface ColorbarHighlight {
  mode: ColorbarHighlightMode
  band: number
}

export const DEFAULT_HIGHLIGHT_BAND = 0.05

/** `onColorbarHover`'s event: trace `curveNumber`'s colorbar at value `z`, the values it picks (`range`), and how many
 *  of its cells match (all of them, in view or not) */
export interface ColorbarHoverEvent {
  curveNumber: number
  z: number
  range: [number, number]
  cells: number
}

/** A trace's `colorbar.highlight` / `highlightband`, resolved (`null`: off) */
export function colorbarHighlight(opts: { highlight?: ColorbarHighlightMode | false, highlightband?: number }): ColorbarHighlight | null {
  if (opts.highlight === false) return null
  return { mode: opts.highlight ?? 'near', band: opts.highlightband ?? DEFAULT_HIGHLIGHT_BAND }
}

const clamp = (v: number, [z0, z1]: readonly [number, number]) => min(max(v, min(z0, z1)), max(z0, z1))

/** The values `v` picks, `[lo, hi]`, within the color range `zrange` (`v` clamped to it) */
export function highlightRange(v: number, { mode, band }: ColorbarHighlight, zrange: readonly [number, number]): [number, number] {
  const lo = min(...zrange), hi = max(...zrange)
  const c = clamp(v, zrange)
  if (mode === 'above') return [c, hi]
  if (mode === 'below') return [lo, c]
  const b = band * (hi - lo)
  return [max(lo, c - b), min(hi, c + b)]
}

/** Whether a cell of value `z` matches `range`: by its color's value (clamped to `zrange`) */
export const highlightMatch = (z: number, [lo, hi]: readonly [number, number], zrange: readonly [number, number]) => {
  const c = clamp(z, zrange)
  return c >= lo && c <= hi
}

/** How many of a heatmap's cells match `range`: its `z`, rows of columns (`undefined` where there's no number) */
export function highlightCount(z: readonly (readonly (number | undefined)[])[], range: readonly [number, number], zrange: readonly [number, number]): number {
  let n = 0
  for (const row of z) for (const v of row) if (v !== undefined && highlightMatch(v, range, zrange)) n++
  return n
}

/** The bar's value at pixel `y` (clamped to the bar): `zrange[0]` at its bottom, `zrange[1]` at its top */
export function zAtY({ y: top, height }: { y: number, height: number }, [z0, z1]: readonly [number, number], y: number): number {
  const f = height > 0 ? min(max((top + height - y) / height, 0), 1) : 0
  return z0 + f * (z1 - z0)
}

/** The bar's pixel y of value `z` */
export function yOfZ({ y: top, height }: { y: number, height: number }, [z0, z1]: readonly [number, number], z: number): number {
  const f = z1 === z0 ? 0 : (z - z0) / (z1 - z0)
  return top + height - f * height
}

/** A horizontal bar's value at pixel `x` (clamped to the bar): `zrange[0]` at its left end, `zrange[1]` at its right */
export function zAtX({ x: left, width }: { x: number, width: number }, [z0, z1]: readonly [number, number], x: number): number {
  const f = width > 0 ? min(max((x - left) / width, 0), 1) : 0
  return z0 + f * (z1 - z0)
}

/** A horizontal bar's pixel x of value `z` */
export function xOfZ({ x: left, width }: { x: number, width: number }, [z0, z1]: readonly [number, number], z: number): number {
  const f = z1 === z0 ? 0 : (z - z0) / (z1 - z0)
  return left + f * width
}

type Bar = { orientation: 'v' | 'h', fill: { x: number, y: number, width: number, height: number }, zrange: readonly [number, number] }

/** A bar's value at a point (its x along a horizontal bar, its y up a vertical one) */
export const zAtPoint = (cb: Bar, x: number, y: number) => cb.orientation === 'h' ? zAtX(cb.fill, cb.zrange, x) : zAtY(cb.fill, cb.zrange, y)

/** Where value `z` is along a bar: its x (horizontal) or y (vertical) */
export const posOfZ = (cb: Bar, z: number) => cb.orientation === 'h' ? xOfZ(cb.fill, cb.zrange, z) : yOfZ(cb.fill, cb.zrange, z)
