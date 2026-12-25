/**
 * plotly's `dragmode: 'pan'`: dragging the plot area shifts the ranges of the axes without `fixedrange`, and
 * `onRelayout` gets the new ranges at the end, keyed and formatted as plotly's (`'xaxis.range[0]'`, …; date
 * axes as date strings). Pure; `<SvgPlot>` does the dragging.
 */
import type { AxisId, Layout } from './schema'
import type { AxisType } from './ticks'
import { ms2DateTime } from '../core/dates'

export { ms2DateTime }

/** plotly's `config.doubleClick`, on the plot area: `'reset'` goes back to the layout's ranges (autoranging axes it
 *  gives none), `'autosize'` autoranges, and `'reset+autosize'` (the default) resets after a pan or zoom and
 *  autoranges otherwise. `false` keeps the ranges (`onRelayout` still gets `{}`, as plotly's `plotly_relayout`). */
export type DoubleClick = false | 'reset' | 'autosize' | 'reset+autosize'

/** What touch does on the plot area (pltly's; plotly's touch drags pan or zoom wherever `dragmode` allows):
 *  - `'scroll'` (default): a swipe scrolls the page; a tap shows the hover there.
 *  - `'drag'`: one finger pans or zooms, per `dragmode`, as the mouse does, and the page doesn't scroll.
 *  - `'scrub'`: one finger dragged sideways moves the hover with it (no pan, no scroll), and the hover stays when it
 *    lifts; a vertical swipe scrolls the page (`touch-action: pan-y`); two fingers pan and pinch x; a double tap is a
 *    double-click. */
export type TouchMode = 'scroll' | 'drag' | 'scrub'

export const AXIS_KEYS = { x: 'xaxis', y: 'yaxis', y2: 'yaxis2' } as const

/**
 * Per axis, what a pan of it is kept under (plotly `applyUIRevisions`, scoped per axis): its `uirevision` (default
 * the layout's) and its `range` / `autorange` input. Unlike plotly, pans are kept without any `uirevision` too.
 */
export function panKeys(layout: Layout): Record<AxisId, string> {
  const key = (id: AxisId) => {
    const ax = layout[AXIS_KEYS[id]]
    return JSON.stringify([ax?.uirevision ?? layout.uirevision, ax?.range, ax?.autorange])
  }
  return { x: key('x'), y: key('y'), y2: key('y2') }
}

/** The kept ranges whose axes' keys haven't changed (null if none). */
export function keptRanges<R>(
  kept: { keys: Record<AxisId, string>, ranges: Partial<Record<AxisId, R>> } | null,
  keys: Record<AxisId, string>,
): Partial<Record<AxisId, R>> | null {
  if (!kept) return null
  const out = Object.fromEntries((Object.entries(kept.ranges) as [AxisId, R][]).filter(([id]) => kept.keys[id] === keys[id]))
  return Object.keys(out).length ? out : null
}

/** What a drag on the plot area does: plotly's `dragmode`, `'zoom'` unless set (`'select'` / `'lasso'` do nothing). */
export function dragMode(layout: Layout): 'pan' | 'zoom' | null {
  const mode = layout.dragmode === undefined ? 'zoom' : layout.dragmode
  return mode === 'pan' || mode === 'zoom' ? mode : null
}

/** The axes a drag on the plot area pans or zooms: those the layout has, without `fixedrange`. */
export function dragAxes(layout: Layout): AxisId[] {
  if (!dragMode(layout)) return []
  const ids: AxisId[] = []
  if (!layout.xaxis?.fixedrange) ids.push('x')
  if (!layout.yaxis?.fixedrange) ids.push('y')
  if (layout.yaxis2 && !layout.yaxis2.fixedrange) ids.push('y2')
  return ids
}

/** The axes a wheel zooms (`config.scrollZoom`): those the layout has, without `fixedrange`, whatever the `dragmode`
 *  (plotly attaches its wheel handler to every drag cover). */
export function zoomAxes(layout: Layout): AxisId[] {
  const ids: AxisId[] = []
  if (!layout.xaxis?.fixedrange) ids.push('x')
  if (!layout.yaxis?.fixedrange) ids.push('y')
  if (layout.yaxis2 && !layout.yaxis2.fixedrange) ids.push('y2')
  return ids
}

/** plotly `dragbox#zoomWheel`: how much a wheel event's `deltaY` scales the ranges (over 1 zooms out). */
export function wheelZoom(deltaY: number): number {
  return Math.exp(Math.min(Math.max(deltaY, -20), 20) / 200)
}

/** `range` scaled by `zoom` about the value at fraction `f` of it (from its start: x's left, y's bottom), which
 *  stays put (plotly `zoomWheelOneAxis`). */
export function zoomAbout(range: readonly [number, number], f: number, zoom: number): [number, number] {
  const v0 = range[0] + (range[1] - range[0]) * f
  return [v0 + (range[0] - v0) * zoom, v0 + (range[1] - v0) * zoom]
}

/** Fingers closer than this (px, horizontally) only pan a pinch: they're stacked, not spread along x. */
export const MIN_PINCH = 24

/** x's range during a two-finger gesture: `range` when the fingers were at `start` (px along an axis `length` px
 *  long), now at `now`. The midpoint pans, and the change in their spacing zooms about it, so the values under the
 *  fingers stay under them. Fingers that start under `MIN_PINCH` apart only pan. */
export function pinchRange(range: readonly [number, number], start: readonly [number, number], now: readonly [number, number], length: number): [number, number] {
  const s0 = Math.abs(start[1] - start[0])
  const zoom = s0 < MIN_PINCH ? 1 : s0 / Math.max(Math.abs(now[1] - now[0]), MIN_PINCH)
  const span = range[1] - range[0]
  const v = range[0] + span * (start[0] + start[1]) / 2 / length
  const lo = v - span * zoom * (now[0] + now[1]) / 2 / length
  return [lo, lo + span * zoom]
}

/** `range` after a drag of `px` along an axis `length` px long: the data moves with the pointer, so dragging right
 *  (x) shows lower values, and dragging down (y) higher ones. */
export function panRange(range: readonly [number, number], id: AxisId, px: number, length: number): [number, number] {
  const shift = px * (range[1] - range[0]) / length * (id === 'x' ? -1 : 1)
  return [range[0] + shift, range[1] + shift]
}

const AXIS_NAMES: Record<AxisId, string> = { x: 'xaxis', y: 'yaxis', y2: 'yaxis2' }

/** plotly's `plotly_relayout` update for panned `ranges`: `{ 'xaxis.range[0]': …, 'xaxis.range[1]': … }` per axis. */
export function relayoutUpdate(ranges: Partial<Record<AxisId, readonly [number, number]>>, types: Record<AxisId, AxisType>): Record<string, number | string> {
  const out: Record<string, number | string> = {}
  for (const id of ['x', 'y', 'y2'] as const) {
    const r = ranges[id]
    if (!r) continue
    const v = (n: number) => types[id] === 'date' ? ms2DateTime(n) : n
    out[`${AXIS_NAMES[id]}.range[0]`] = v(r[0])
    out[`${AXIS_NAMES[id]}.range[1]`] = v(r[1])
  }
  return out
}

/** plotly `cartesian/constants`: a zoom box narrower than `MINDRAG` px in a direction doesn't zoom it; past `MINZOOM`
 *  px it zooms both. */
export const MINDRAG = 8
export const MINZOOM = 20

/** A zoom box, in px from the plot area's top left, and the axes it zooms (`''`: none). */
export interface ZoomBox { l: number, r: number, t: number, b: number, mode: '' | 'x' | 'y' | 'xy' }

/**
 * plotly `dragbox#zoomMove`: the box a drag from `start` to `end` (plot-area px) selects, `[width, height]` the plot
 * area. A drag mostly along x zooms x, the box the plot's height (and likewise y); one long enough both ways, both.
 * `x` / `y`: whether any x / y axis zooms.
 */
export function zoomBox(start: readonly [number, number], end: readonly [number, number], [pw, ph]: readonly [number, number], x: boolean, y: boolean): ZoomBox {
  const [x0, y0] = start
  const x1 = Math.max(0, Math.min(pw, end[0]))
  const y1 = Math.max(0, Math.min(ph, end[1]))
  const dx = Math.abs(x1 - x0)
  const dy = Math.abs(y1 - y0)
  const [l, r, t, b] = [Math.min(x0, x1), Math.max(x0, x1), Math.min(y0, y1), Math.max(y0, y1)]
  if (!y || dy < Math.min(Math.max(dx * 0.6, MINDRAG), MINZOOM)) {
    return dx < MINDRAG || !x ? { l, r: l, t: b, b, mode: '' } : { l, r, t: 0, b: ph, mode: 'x' }
  }
  if (!x || dx < Math.min(dy * 0.6, MINZOOM)) return { l: 0, r: pw, t, b, mode: 'y' }
  return { l, r, t, b, mode: 'xy' }
}

/** plotly `zoomAxRanges`: the part of `range` from fraction `f0` to `f1` of the axis (from its start: x's left,
 *  y's bottom). */
export function zoomRange(range: readonly [number, number], f0: number, f1: number): [number, number] {
  const span = range[1] - range[0]
  return [range[0] + span * f0, range[0] + span * f1]
}

/** The new ranges for `box`, from the plot area's `ranges` and size, for the axes in `ids` its mode zooms. */
export function zoomRanges(
  box: ZoomBox,
  ranges: Partial<Record<AxisId, readonly [number, number]>>,
  ids: readonly AxisId[],
  [pw, ph]: readonly [number, number],
): Partial<Record<AxisId, [number, number]>> {
  const out: Partial<Record<AxisId, [number, number]>> = {}
  for (const id of ids) {
    const range = ranges[id]
    if (!range) continue
    if (id === 'x' && box.mode !== 'y' && box.mode) out.x = zoomRange(range, box.l / pw, box.r / pw)
    if (id !== 'x' && (box.mode === 'y' || box.mode === 'xy')) out[id] = zoomRange(range, (ph - box.b) / ph, (ph - box.t) / ph)
  }
  return out
}

/** plotly `updateZoombox`: the plot area, less the box (an even-odd path, dimmed). */
export function zoomboxPath({ l, r, t, b }: ZoomBox, [pw, ph]: readonly [number, number]): string {
  return `M0,0H${pw}V${ph}H0V0M${l},${t}v${b - t}h${r - l}v-${b - t}h-${r - l}Z`
}

/** plotly `xCorners` / `yCorners` / `xyCorners`: the box's corner marks; `start` is where the drag began. */
export function zoomCorners(box: ZoomBox, [x0, y0]: readonly [number, number]): string {
  const { l, r, t, b, mode } = box
  if (mode === 'x') return `M${l - 0.5},${y0 - MINZOOM - 0.5}h-3v${2 * MINZOOM + 1}h3ZM${r + 0.5},${y0 - MINZOOM - 0.5}h3v${2 * MINZOOM + 1}h-3Z`
  if (mode === 'y') return `M${x0 - MINZOOM - 0.5},${t - 0.5}v-3h${2 * MINZOOM + 1}v3ZM${x0 - MINZOOM - 0.5},${b + 0.5}v3h${2 * MINZOOM + 1}v-3Z`
  if (mode !== 'xy') return 'M0,0Z'
  const c = Math.floor(Math.min(b - t, r - l, MINZOOM) / 2)
  return `M${l - 3.5},${t - 0.5 + c}h3v${-c}h${c}v-3h-${c + 3}Z`
    + `M${r + 3.5},${t - 0.5 + c}h-3v${-c}h${-c}v-3h${c + 3}Z`
    + `M${r + 3.5},${b + 0.5 - c}h-3v${c}h${-c}v3h${c + 3}Z`
    + `M${l - 3.5},${b + 0.5 - c}h3v${c}h${c}v3h-${c + 3}Z`
}
