/**
 * plotly's `dragmode: 'pan'`: dragging the plot area shifts the ranges of the axes without `fixedrange`, and
 * `onRelayout` gets the new ranges at the end, keyed and formatted as plotly's (`'xaxis.range[0]'`, …; date
 * axes as date strings). Pure; `<SvgPlot>` does the dragging.
 */
import { AXIS_IDS, letterOf, type AxisId, type Layout, type XAxisId } from './schema'
import { AXIS_KEYS } from './movable'
import { linkedZoom, type DragLinks } from './constraints'
import type { AxisType } from './ticks'
import type { Scene } from './scene'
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
 *    lifts; a vertical swipe scrolls the page (`touch-action: pan-y`), or, with `ScrubDirection` `'any'`, moves the
 *    hover too (the page scrolls from outside the plot areas); two fingers pan x with their midpoint, and pinch
 *    it about them once their distance apart changes by `PINCH_DEADZONE` (a slide, or a turn, doesn't zoom); a double
 *    tap is a double-click. With `loupe`, a finger held still `LONG_PRESS_MS` shows what's under it, magnified, as it
 *    then drags any way (the page doesn't scroll), until it lifts.
 *  - `'pan'`: one finger dragged sideways pans x, and a vertical swipe scrolls the page; two fingers zoom x about
 *    where they began (no pan); a tap shows the hover (pins a heatmap cell); a long press (`LONG_PRESS_MS`), then a
 *    drag, moves the hover with the finger (`'scrub'`'s, which stays when it lifts; `loupe` magnifies what's under
 *    it); a double tap is a double-click. */
export type TouchMode = 'scroll' | 'drag' | 'scrub' | 'pan'

/** With `touch: 'scrub'`, which one-finger drags on a plot area move the hover: `'sideways'` (default) those mostly
 *  sideways, a vertical swipe scrolling the page; `'any'` all of them, so the page scrolls only from outside the plot
 *  areas (the margins, tick labels, the legend, the page beside the plot). Either way two fingers pan and pinch x, and
 *  one on an x axis's tick labels pans it. */
export type ScrubDirection = 'sideways' | 'any'

/** A finger on the plot area with `touch: 'pan'`, and which gesture has it: a pan (`usePan`) or a long press's scrub
 *  (`HoverLayer`). The first to claim it keeps it (`<SvgPlot>` shares one between them). */
export interface TouchClaim { id: number, by: 'pan' | 'scrub' | null }

/**
 * Per axis, what a pan of it is kept under (plotly `applyUIRevisions`, scoped per axis): its `uirevision` (default
 * the layout's) and its `range` / `autorange` input. Unlike plotly, pans are kept without any `uirevision` too.
 */
export function panKeys(layout: Layout): Record<AxisId, string> {
  const key = (id: AxisId) => {
    const ax = layout[AXIS_KEYS[id]]
    return JSON.stringify([ax?.uirevision ?? layout.uirevision, ax?.range, ax?.autorange])
  }
  return Object.fromEntries(AXIS_IDS.map(id => [id, key(id)])) as Record<AxisId, string>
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
 *  long), now at `now`. The midpoint pans, and their spacing's change from `from` (default: theirs at `start`) zooms
 *  about it, so the values under the fingers stay under them. `null`, or under `MIN_PINCH`: they only pan. */
export function pinchRange(range: readonly [number, number], start: readonly [number, number], now: readonly [number, number], length: number, from: number | null = Math.abs(start[1] - start[0])): [number, number] {
  const zoom = from === null || from < MIN_PINCH ? 1 : from / Math.max(Math.abs(now[1] - now[0]), MIN_PINCH)
  const span = range[1] - range[0]
  const v = range[0] + span * (start[0] + start[1]) / 2 / length
  const lo = v - span * zoom * (now[0] + now[1]) / 2 / length
  return [lo, lo + span * zoom]
}

/** How much two fingers' distance apart changes, as a fraction of where it began, before `touch: 'scrub'`'s fingers
 *  pinch: until then they only pan, so a slide doesn't creep in or out */
export const PINCH_DEADZONE = 0.08

/** Whether two fingers that began `d0` px apart (in any direction) and are now `d` apart pinch, and if so, the spacing
 *  along x their zoom counts from (`pinchRange`'s `from`): `sx`, theirs now, less the part of the change the dead zone
 *  took (`PINCH_DEADZONE`), so the zoom starts where the dead zone ends, however far a move went past it. `null`
 *  within it: they pan. Fingers turning about each other keep their distance, and only pan. */
export function pinchFrom(d0: number, d: number, sx: number): number | null {
  if (Math.abs(d - d0) < PINCH_DEADZONE * d0 || !d) return null
  return d0 * (1 + Math.sign(d - d0) * PINCH_DEADZONE) * (sx / d)
}

/** x's range during a two-finger pinch with `touch: 'pan'`: `range` when the fingers were at `start` (px along an
 *  axis `length` px long), zoomed by the change in their spacing about the value between them then. They don't pan
 *  it (one finger does). Fingers under `MIN_PINCH` apart don't zoom it. */
export function pinchZoom(range: readonly [number, number], start: readonly [number, number], now: readonly [number, number], length: number): [number, number] {
  const s0 = Math.abs(start[1] - start[0])
  if (s0 < MIN_PINCH) return [range[0], range[1]]
  return zoomAbout(range, (start[0] + start[1]) / 2 / length, s0 / Math.max(Math.abs(now[1] - now[0]), MIN_PINCH))
}

/** `range` after a drag of `px` along an axis `length` px long: the data moves with the pointer, so dragging right
 *  (x) shows lower values, and dragging down (y) higher ones. */
export function panRange(range: readonly [number, number], id: AxisId, px: number, length: number): [number, number] {
  const shift = px * (range[1] - range[0]) / length * (letterOf(id) === 'x' ? -1 : 1)
  return [range[0] + shift, range[1] + shift]
}

/** px a finger's band along an x axis's tick labels is at least (`xLabelBand`), from the plot area's edge: a
 *  fingertip's, and then some */
export const LABEL_BAND_MIN = 32

/** An x axis's tick-label band, where one finger pans x with `touch: 'scrub'` (there's nothing there to scrub): from
 *  the bottom edge of the plot area over its labels, past them by 12px, `LABEL_BAND_MIN` tall at least (within the
 *  figure); as wide as the axis, and its labels where they overhang it. `null` without labels. */
export function xLabelBand(scene: Scene, id: XAxisId): { x: number, y: number, width: number, height: number } | null {
  const ax = id === 'x2' ? scene.xaxis2 : scene.xaxis
  const boxes = ax?.ticks.flatMap(t => t.label ? [t.label.box] : []) ?? []
  const panels = scene.subplots.filter(p => p.xaxis === id)
  if (!ax || !boxes.length || !panels.length) return null
  const top = Math.min(...boxes.map(b => b.top))
  const bottom = Math.max(...boxes.map(b => b.bottom))
  const x0 = Math.min(panels[0].x, ...boxes.map(b => b.left))
  const x1 = Math.max(panels[0].x + panels[0].width, ...boxes.map(b => b.right))
  // (the panels' bottom edge nearest over the labels)
  const edge = Math.max(...panels.map(p => p.y + p.height).filter(y => y <= top + 0.5), Math.min(top, ...panels.map(p => p.y + p.height)))
  const y1 = Math.min(scene.height, Math.max(bottom + 12, edge + LABEL_BAND_MIN))
  return { x: x0, y: edge, width: x1 - x0, height: y1 - edge }
}

/** An axis's `minallowed` / `maxallowed`, in its range's units (`null`: that end has none) */
export type AxisBounds = readonly [number | null, number | null]

/** `range` within `bounds`, at its span: shifted back in, and no wider than they are. So a pan stops at an edge, a
 *  zoom out stops at the bounds, and a zoom about a point that would cross an edge keeps the edge in place, on every
 *  move of a drag (plotly's `limitRange` cuts a range at the end: its pans narrow, then snap). */
export function withinBounds(range: readonly [number, number], bounds: AxisBounds | undefined): [number, number] {
  if (!bounds) return [range[0], range[1]]
  const [lo, hi] = bounds
  const rev = range[1] < range[0]
  let [a, b] = rev ? [range[1], range[0]] : [range[0], range[1]]
  const span = b - a
  if (lo !== null && hi !== null && span >= hi - lo) [a, b] = [lo, hi]
  else if (lo !== null && a < lo) [a, b] = [lo, lo + span]
  else if (hi !== null && b > hi) [a, b] = [hi - span, hi]
  return rev ? [b, a] : [a, b]
}

/** plotly's `plotly_relayout` update for panned `ranges`: `{ 'xaxis.range[0]': …, 'xaxis.range[1]': … }` per axis. */
export function relayoutUpdate(ranges: Partial<Record<AxisId, readonly [number, number]>>, types: Partial<Record<AxisId, AxisType>>): Record<string, number | string> {
  const out: Record<string, number | string> = {}
  for (const id of AXIS_IDS) {
    const r = ranges[id]
    if (!r) continue
    const v = (n: number) => types[id] === 'date' ? ms2DateTime(n) : n
    out[`${AXIS_KEYS[id]}.range[0]`] = v(r[0])
    out[`${AXIS_KEYS[id]}.range[1]`] = v(r[1])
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
 * `x` / `y`: whether any x / y axis zooms. `constrained` (the plot's x and y keep a ratio, `DragLinks`): past `MINZOOM`
 * px either way the box zooms both, grown to the plot area's aspect along the drag's lesser direction.
 */
export function zoomBox(start: readonly [number, number], end: readonly [number, number], [pw, ph]: readonly [number, number], x: boolean, y: boolean, constrained = false): ZoomBox {
  const [x0, y0] = start
  const x1 = Math.max(0, Math.min(pw, end[0]))
  const y1 = Math.max(0, Math.min(ph, end[1]))
  const dx = Math.abs(x1 - x0)
  const dy = Math.abs(y1 - y0)
  const [l, r, t, b] = [Math.min(x0, x1), Math.max(x0, x1), Math.min(y0, y1), Math.max(y0, y1)]
  if (constrained) {
    if (dx <= MINZOOM && dy <= MINZOOM) return { l, r: l, t: b, b, mode: '' }
    if (dx / pw > dy / ph) {
      const h = dx * ph / pw
      return y0 > y1 ? { l, r, t: y0 - h, b, mode: 'xy' } : { l, r, t, b: y0 + h, mode: 'xy' }
    }
    const w = dy * pw / ph
    return x0 > x1 ? { l: x0 - w, r, t, b, mode: 'xy' } : { l, r: x0 + w, t, b, mode: 'xy' }
  }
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

/** The new ranges for `box`, from the plot area's `ranges` and size, for the axes in `ids` its mode zooms, and those
 *  `links` carries along (plotly `zoomAxRanges`: by as much, about their centers). */
export function zoomRanges(
  box: ZoomBox,
  ranges: Partial<Record<AxisId, readonly [number, number]>>,
  ids: readonly AxisId[],
  [pw, ph]: readonly [number, number],
  links: Pick<DragLinks, 'x' | 'y'> = { x: [], y: [] },
): Partial<Record<AxisId, [number, number]>> {
  const out: Partial<Record<AxisId, [number, number]>> = {}
  const zoomed = (letter: 'x' | 'y', [f0, f1]: readonly [number, number]) => {
    for (const id of ids) {
      const range = ranges[id]
      if (range && letterOf(id) === letter) out[id] = zoomRange(range, f0, f1)
    }
    for (const id of links[letter]) {
      const range = ranges[id]
      if (range) out[id] = linkedZoom(range, f0, f1)
    }
  }
  if (box.mode === 'x' || box.mode === 'xy') zoomed('x', [box.l / pw, box.r / pw])
  if (box.mode === 'y' || box.mode === 'xy') zoomed('y', [(ph - box.b) / ph, (ph - box.t) / ph])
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
