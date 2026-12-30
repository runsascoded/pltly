/**
 * A heatmap's picked rows and columns (pltly's; with `hovercross`, in its styles): where a press picks (a row's band of
 * the y axis's labels; a column from a panel under the heatmap, on its x axis: a line's), and how a click, a tap or a
 * drag changes the picks. `hoverCross` / `crossBands` draw them.
 */
import { axisById, bandAt, bandSpan, crossBands, xAxisOf, yAxisOf, type CellBox, type HoverCross, type HoverHeatmapTrace, type HoverModel } from './hover'

const { max, min } = Math

/** A heatmap's picked rows and columns: indices into its z (rows: z's first index, columns: its second) */
export interface HeatmapPicks { trace: number, rows: readonly number[], cols: readonly number[] }

/** One of a heatmap's rows or columns, by index (z's first index for a row, its second for a column) */
export interface HeatmapBand { trace: number, part: 'row' | 'column', index: number }

/** Where presses pick: a heatmap's (with `hovercross` showing rows) y axis's label margin, as tall as its cells; and
 *  (showing columns) each other panel on its x axis with a scatter trace (a line under it) */
export interface PickRegion { trace: number, part: 'row' | 'column', box: CellBox }

const regionsOf = new WeakMap<HoverModel, PickRegion[]>()

/** The heatmaps whose rows and columns can be picked: those with `hovercross`, and cells (not `zsmooth`) */
const pickable = (model: HoverModel) =>
  model.traces.filter((t): t is HoverHeatmapTrace => t.kind === 'heatmap' && !t.zsmooth && !!t.cross)

/** A figure's pick regions */
export function pickRegions(model: HoverModel): PickRegion[] {
  const known = regionsOf.get(model)
  if (known) return known
  const out: PickRegion[] = []
  for (const t of pickable(model)) {
    const [xa, ya] = [xAxisOf(model, t), yAxisOf(model, t)]
    const { x, y } = t.calc
    const [y0, y1] = [bandSpan(ya, y, 0), bandSpan(ya, y, y.length - 2)]
    if (t.cross!.row && y0 && y1) {
      // (from the paper's edge to the axis's line, on its side)
      const [top, bottom] = [min(y0[0], y1[0]), max(y0[1], y1[1])]
      const [left, right] = ya.side === 'right' ? [ya.mainLinePosition, model.width] : [0, ya.mainLinePosition]
      if (right > left) out.push({ trace: t.index, part: 'row', box: { x: left, y: ya.offset + top, width: right - left, height: bottom - top } })
    }
    if (t.cross!.column && x.length > 1) {
      for (const s of model.subplots) {
        if (s.xaxis !== t.xaxis || s.yaxes.includes(t.yaxis)) continue
        if (!model.traces.some(u => u.kind === 'scatter' && u.xaxis === s.xaxis && s.yaxes.includes(u.yaxis))) continue
        const pa = axisById(model, s.yaxes[0])
        out.push({ trace: t.index, part: 'column', box: { x: xa.offset, y: pa.offset, width: xa.length, height: pa.length } })
      }
    }
  }
  regionsOf.set(model, out)
  return out
}

const within = (b: CellBox, p: { x: number, y: number }) => p.x >= b.x && p.x < b.x + b.width && p.y >= b.y && p.y < b.y + b.height

/** The pick region at a point (px on the figure) */
export const pickRegionAt = (model: HoverModel, p: { x: number, y: number }): PickRegion | null =>
  pickRegions(model).find(r => within(r.box, p)) ?? null

/** The row or column a point (px on the figure) in a pick region picks: the band under it */
export function pickAt(model: HoverModel, p: { x: number, y: number }): HeatmapBand | null {
  const r = pickRegionAt(model, p)
  return r && bandAlong(model, r.trace, r.part, p, false)
}

/** A heatmap's row (at `p`'s y) or column (at its x), wherever the other coordinate is; `clamp`: past its first or
 *  last band in view, that one (a drag's run, carried past the cells) */
export function bandAlong(model: HoverModel, trace: number, part: 'row' | 'column', p: { x: number, y: number }, clamp = true): HeatmapBand | null {
  const t = pickable(model).find(t => t.index === trace)
  if (!t) return null
  const ax = part === 'row' ? yAxisOf(model, t) : xAxisOf(model, t)
  const edges = part === 'row' ? t.calc.y : t.calc.x
  const px = (part === 'row' ? p.y : p.x) - ax.offset
  const at = bandAt(ax, edges, px)
  if (at !== null && bandSpan(ax, edges, at)) return { trace, part, index: at }
  if (!clamp) return null
  // (the bands in view: the nearest one's)
  let [best, dist] = [-1, Infinity]
  for (let i = 0; i + 1 < edges.length; i++) {
    const s = bandSpan(ax, edges, i)
    if (!s) continue
    const d = px < s[0] ? s[0] - px : px >= s[1] ? px - s[1] : 0
    if (d < dist) [best, dist] = [i, d]
  }
  return best < 0 ? null : { trace, part, index: best }
}

/** The indices from `a` to `b` */
const run = (a: number, b: number) => Array.from({ length: Math.abs(b - a) + 1 }, (_, k) => min(a, b) + k)
const sorted = (is: readonly number[]) => [...new Set(is)].sort((a, b) => a - b)

/** How a press changes the picks:
 *  - `'click'`: a mouse's plain click: the band alone (on a picked one: without it)
 *  - `'toggle'`: a tap, or Cmd / Ctrl-click: the band added, or (picked) taken out
 *  - `'run'`: Shift-click, or a drag (from `from` to the band): those bands alone, or (`add`: Cmd / Ctrl held) added */
export type PickHow = { how: 'click' } | { how: 'toggle' } | { how: 'run', from: number, add?: boolean }

/** The picks after a press on `band` (`null`: none). Another heatmap's picks go */
export function pickWith(picks: HeatmapPicks | null | undefined, band: HeatmapBand, how: PickHow): HeatmapPicks | null {
  const own = picks && picks.trace === band.trace ? picks : { trace: band.trace, rows: [], cols: [] }
  const key = band.part === 'row' ? 'rows' : 'cols'
  const cur = own[key]
  const has = cur.includes(band.index)
  const next = how.how === 'click' ? has ? cur.filter(i => i !== band.index) : [band.index]
    : how.how === 'toggle' ? has ? cur.filter(i => i !== band.index) : [...cur, band.index]
    : how.add ? [...cur, ...run(how.from, band.index)] : run(how.from, band.index)
  return normalPicks({ ...own, [key]: next })
}

/** Picks with their indices sorted, each once; `null` with none */
export function normalPicks(picks: HeatmapPicks | null | undefined): HeatmapPicks | null {
  if (!picks || (!picks.rows.length && !picks.cols.length)) return null
  return { trace: picks.trace, rows: sorted(picks.rows), cols: sorted(picks.cols) }
}

/** Whether two picks are the same (either `null`: both) */
export function samePicks(a: HeatmapPicks | null | undefined, b: HeatmapPicks | null | undefined): boolean {
  const [x, y] = [normalPicks(a), normalPicks(b)]
  if (!x || !y) return !x && !y
  const same = (p: readonly number[], q: readonly number[]) => p.length === q.length && p.every((v, i) => v === q[i])
  return x.trace === y.trace && same(x.rows, y.rows) && same(x.cols, y.cols)
}

/** Whether two bands are the same (either `null`: both) */
export const sameBand = (a: HeatmapBand | null | undefined, b: HeatmapBand | null | undefined): boolean =>
  !a || !b ? !a && !b : a.trace === b.trace && a.part === b.part && a.index === b.index

/** The picks' cross: their rows and columns, the rest veiled (`hovercross`'s styles); `null` with none in view */
export function pickCross(model: HoverModel, picks: HeatmapPicks | null | undefined): HoverCross | null {
  const t = picks && pickable(model).find(t => t.index === picks.trace)
  if (!t || !picks) return null
  const cross: HoverCross = { veil: [], cells: [], rails: [], bands: [], points: [] }
  const runs = crossBands(model, t, picks.rows, picks.cols, cross)
  return runs.rows.length || runs.cols.length ? cross : null
}
