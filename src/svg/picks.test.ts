import { describe, it, expect } from 'vitest'
import { heatmap } from './modules'
import { layoutScene } from './scene'
import { hoverCross, type CellBox, type HoverModel } from './hover'
import { bandAlong, pickAt, pickCross, pickRegions, pickWith, samePicks, type HeatmapPicks, type PickHow } from './picks'
import type { HoverCrossStyle, Layout, Trace } from './schema'
import type { MeasureText } from './legend'

const { round } = Math

// plot area: x 50..450 (400px), y 50..250 (200px)
const LAYOUT: Layout = { width: 500, height: 300, margin: { l: 50, r: 50, t: 50, b: 50 }, showlegend: false, hovermode: 'closest' }
const measure: MeasureText = (text, font) => ({ width: text.length * 6, height: font.size, ascent: 10, descent: 3 })
const model = (data: Trace[], layout: Layout = {}): HoverModel =>
  layoutScene(data, { ...LAYOUT, ...layout }, { width: 500, height: 300, measureText: measure, modules: [heatmap] }).hover

// 3 rows × 5 columns: columns 80px (x 50..450), rows 66.67px (y 50..250, row 0 at the bottom); every cell one gray
const z = [[1, 2, 3, 4, 5], [6, 7, 8, 9, 10], [11, 12, 13, 14, 15]]
const gray = [[0, 'rgb(100,100,100)'], [1, 'rgb(100,100,100)']]
const grid = (hovercross: HoverCrossStyle | string = 'row+column', own: Partial<Trace> = {}) =>
  model([{ type: 'heatmap', z, showscale: false, colorscale: gray, hovercross, ...own } as Trace])
// the heatmap over a line on y2: y 50..170 (rows 40px), y2 190..250
const strip = (hovercross: HoverCrossStyle | string = 'row+column', line = true) => model([
  { type: 'heatmap', z, showscale: false, colorscale: gray, hovercross } as Trace,
  ...line ? [{ type: 'scatter', mode: 'lines', x: [0, 1, 2, 3, 4], y: [1, 2, 3, 2, 1], yaxis: 'y2' } as Trace] : [],
], { yaxis: { domain: [0.4, 1] }, yaxis2: { domain: [0, 0.3] } })

const r2 = (v: number) => round(v * 100) / 100
const box = (b: CellBox) => ({ x: r2(b.x), y: r2(b.y), width: r2(b.width), height: r2(b.height) })

describe('where presses pick', () => {
  it("a row's band of the y axis's labels (paper edge to the axis line, as tall as the cells); a column from a panel under the heatmap, on its x axis, with a line", () => {
    const regions = (m: HoverModel) => pickRegions(m).map(r => ({ ...r, box: box(r.box) }))
    // (the axis line's middle: half its width left of the plot)
    expect(regions(grid())).toEqual([{ trace: 0, part: 'row', box: { x: 0, y: 50, width: 49.5, height: 200 } }])
    expect(regions(strip())).toEqual([
      { trace: 0, part: 'row', box: { x: 0, y: 50, width: 49.5, height: 120 } },
      { trace: 0, part: 'column', box: { x: 50, y: 190, width: 400, height: 60 } },
    ])
    // (what `hovercross` shows; no line, no column's region; none without `hovercross`, or with `zsmooth`)
    expect([regions(strip('row')), regions(strip('column')), regions(strip('row+column', false))].map(rs => rs.map(r => r.part))).toEqual([['row'], ['column'], ['row']])
    expect([pickRegions(grid('none')), pickRegions(model([{ type: 'heatmap', z } as Trace])), pickRegions(grid('row+column', { zsmooth: 'fast' }))]).toEqual([[], [], []])
    // (on the right with the y axis)
    expect(regions(model([{ type: 'heatmap', z, showscale: false, hovercross: 'row' } as Trace], { yaxis: { side: 'right' } }))).toEqual([{ trace: 0, part: 'row', box: { x: 450.5, y: 50, width: 49.5, height: 200 } }])
  })

  it('the band under a point there: a row by its y, a column by its x; none elsewhere', () => {
    const m = strip()
    expect([
      pickAt(m, { x: 20, y: 60 }),
      pickAt(m, { x: 20, y: 165 }),
      pickAt(m, { x: 250, y: 220 }),
      pickAt(m, { x: 449, y: 200 }),
      pickAt(m, { x: 250, y: 110 }),
      pickAt(m, { x: 20, y: 180 }),
    ]).toEqual([
      { trace: 0, part: 'row', index: 2 },
      { trace: 0, part: 'row', index: 0 },
      { trace: 0, part: 'column', index: 2 },
      { trace: 0, part: 'column', index: 4 },
      null,
      null,
    ])
  })

  it("a drag's band: along its axis wherever the other coordinate is, past the cells the nearest in view", () => {
    const m = strip()
    expect([
      bandAlong(m, 0, 'row', { x: 300, y: 100 }),
      bandAlong(m, 0, 'row', { x: 300, y: 5 }),
      bandAlong(m, 0, 'row', { x: 300, y: 280 }),
      bandAlong(m, 0, 'column', { x: 480, y: 0 }),
      bandAlong(m, 0, 'row', { x: 300, y: 5 }, false),
      bandAlong(m, 1, 'row', { x: 300, y: 100 }),
    ]).toEqual([
      { trace: 0, part: 'row', index: 1 },
      { trace: 0, part: 'row', index: 2 },
      { trace: 0, part: 'row', index: 0 },
      { trace: 0, part: 'column', index: 4 },
      null,
      null,
    ])
  })
})

describe('how a press changes the picks (`pickWith`)', () => {
  const row = (index: number) => ({ trace: 0, part: 'row' as const, index })
  const col = (index: number) => ({ trace: 0, part: 'column' as const, index })
  const picks = (rows: number[], cols: number[] = []): HeatmapPicks => ({ trace: 0, rows, cols })
  const click: PickHow = { how: 'click' }
  const toggle: PickHow = { how: 'toggle' }

  it("a click: the band alone, or (picked) without it; a toggle adds or takes out; a run replaces, or adds; the other part's kept; another heatmap's go; none: `null`", () => {
    expect([
      pickWith(null, row(1), click),
      pickWith(picks([0, 2], [3]), row(1), click),
      pickWith(picks([0, 1, 2]), row(1), click),
      pickWith(picks([1]), row(1), click),
      pickWith(picks([0]), row(2), toggle),
      pickWith(picks([0, 2]), row(0), toggle),
      pickWith(picks([1], [4]), col(3), { how: 'run', from: 0 }),
      pickWith(picks([], [4]), col(0), { how: 'run', from: 2, add: true }),
      pickWith({ trace: 1, rows: [0], cols: [] }, row(1), click),
    ]).toEqual([
      picks([1]),
      picks([1], [3]),
      picks([0, 2]),
      null,
      picks([0, 2]),
      picks([2]),
      picks([1], [0, 1, 2, 3]),
      picks([], [0, 1, 2, 4]),
      picks([1]),
    ])
  })

  it('the same picks: by trace and indices, in any order; `null` and none alike', () => {
    expect([
      samePicks(picks([2, 0]), picks([0, 2])),
      samePicks(picks([0]), { trace: 1, rows: [0], cols: [] }),
      samePicks(picks([], []), null),
      samePicks(null, undefined),
      samePicks(picks([0]), picks([], [0])),
    ]).toEqual([true, false, true, true, false])
  })
})

describe("the picks' cross (`hovercross`'s styles)", () => {
  /** The cross's veil, cells (by their edges) and rails, rounded */
  const drawn = (c: ReturnType<typeof pickCross>) => c && {
    veil: c.veil.map(v => ({ ...box(v), opacity: v.opacity })),
    cells: c.cells.map(b => ({ x: [r2(b.x), r2(b.x + b.width)], y: [r2(b.y), r2(b.y + b.height)], part: b.part })),
    rails: c.rails.map(l => ({ x1: r2(l.x1), y1: r2(l.y1), x2: r2(l.x2), y2: r2(l.y2) })),
  }

  it('rows and columns: the cells in neither veiled (their union shows)', () => {
    expect(drawn(pickCross(grid(), { trace: 0, rows: [0, 1], cols: [4] }))).toEqual({
      veil: [{ x: 50, y: 50, width: 320, height: 66.67, opacity: 0.25 }],
      cells: [],
      rails: [],
    })
    // (rows alone: every column past them)
    expect(drawn(pickCross(grid(), { trace: 0, rows: [1], cols: [] }))!.veil).toEqual([
      { x: 50, y: 50, width: 400, height: 66.67, opacity: 0.25 },
      { x: 50, y: 183.33, width: 400, height: 66.67, opacity: 0.25 },
    ])
  })

  it("a run widens as a whole (its outer edges out, within the axis), its rails along those; apart, each widens on its own; none: `null`", () => {
    // rows 0 and 1: y 116.67..250; widened 5 each way, the bottom at the axis's end
    const run = drawn(pickCross(grid({ show: 'row', fade: false, widen: 10, outline: 1 }), { trace: 0, rows: [1, 0], cols: [] }))!
    expect(run.cells).toEqual([
      ...[50, 130, 210, 290, 370].map(x => ({ x: [x, x + 80], y: [183.33, 250], part: 'row' })),
      ...[50, 130, 210, 290, 370].map(x => ({ x: [x, x + 80], y: [111.67, 183.33], part: 'row' })),
    ])
    expect(run.rails).toEqual([{ x1: 50, y1: 111.17, x2: 450, y2: 111.17 }, { x1: 50, y1: 250.5, x2: 450, y2: 250.5 }])
    // columns 1 and 3 (x 130..210, 290..370): two runs
    const apart = drawn(pickCross(grid({ show: 'column', fade: false, widen: 10, outline: 1 }), { trace: 0, rows: [], cols: [3, 1] }))!
    expect(apart.cells.map(c => c.x)).toEqual([[125, 215], [125, 215], [125, 215], [285, 375], [285, 375], [285, 375]])
    expect(apart.rails.map(l => l.x1)).toEqual([124.5, 215.5, 284.5, 375.5])
    expect([pickCross(grid(), null), pickCross(grid(), { trace: 0, rows: [], cols: [] }), pickCross(grid('column'), { trace: 0, rows: [1], cols: [] })]).toEqual([null, null, null])
  })

  it('a run of columns carries down the panel under the heatmap as one band', () => {
    const c = pickCross(strip({ show: 'column', widen: 10 }), { trace: 0, rows: [], cols: [1, 2] })!
    expect(c.bands.map(box)).toEqual([{ x: 125, y: 190, width: 170, height: 60 }])
  })

  it("a cross over the picks: no veil of its own, its row's and column's cells drawn even with neither `widen` nor `brighten`", () => {
    const c = hoverCross(grid(), { heatmap: 0, row: 1 }, { veil: false, cells: true })!
    expect(drawn(c)).toEqual({
      veil: [],
      cells: [50, 130, 210, 290, 370].map(x => ({ x: [x, x + 80], y: [116.67, 183.33], part: 'row' })),
      rails: [],
    })
  })
})
