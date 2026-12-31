import { describe, it, expect } from 'vitest'
import { heatmap, histogram, images, scaleanchor, scattergl } from './modules'
import { colorRange } from './colorscale'
import { heatmapCalc, heatmapCells, heatmapImage, makeBoundArray, type HeatmapAxis } from './heatmap'
import { eventPoint, hoverPoints } from './hover'
import { hoverLabels } from './hoverLabels'
import type { MeasureText } from './legend'
import { layoutScene, marksInOrder } from './scene'
import { UnsupportedFeatureError, type ColorBar, type HeatmapTrace, type Layout, type Trace } from './schema'

const { round } = Math

// plot area: x 50..450 (400px), y 50..250 (200px)
const LAYOUT: Layout = { width: 500, height: 300, margin: { l: 50, r: 50, t: 50, b: 50 }, showlegend: false }
/** Deterministic text measurement: 6px per char, ascent 10, descent 3. */
const measure: MeasureText = (text, font) => ({ width: text.length * 6, height: font.size, ascent: 10, descent: 3 })
/** Every module (`pltly/svg/modules`): what these figures draw. */
const modules = [heatmap, histogram, images, scaleanchor, scattergl]
const scene = (data: Trace[], layout: Layout = {}) => layoutScene(data, { ...LAYOUT, ...layout }, { width: 500, height: 300, measureText: measure, modules })

/** 2 rows × 4 columns, at x 0–3 and y 0–1 (`x0` / `y0` / `dx` / `dy` defaults). */
const grid: HeatmapTrace = { type: 'heatmap', z: [[1, 2, 3, 4], [5, 6, null, 8]], showscale: false }

describe('makeBoundArray', () => {
  it('bounds from centers: halfway between, half a step past each end (geometric on log axes)', () => {
    expect([
      makeBoundArray([1, 2, 4], undefined, undefined, 3, 'linear'),
      makeBoundArray([1, 4, 16], undefined, undefined, 3, 'log'),
      // fewer centers than cells: the last step repeats
      makeBoundArray([1, 2], undefined, undefined, 4, 'linear'),
      // one more value than cells: bounds as given
      makeBoundArray([0, 1, 3, 7], undefined, undefined, 3, 'linear'),
    ]).toEqual([[0.5, 1.5, 3, 5], [0.5, 2, 8, 32], [0.5, 1.5, 2.5, 3.5, 4.5], [0, 1, 3, 7]])
  })

  it('without centers: every `dv` from `v0`, half a step before it (category axes too)', () => {
    expect([
      makeBoundArray(null, 10, 2, 3, 'linear'),
      makeBoundArray(null, undefined, undefined, 2, 'linear'),
      makeBoundArray([0, 1, 2], undefined, undefined, 3, 'category'),
    ]).toEqual([[9, 11, 13, 15], [-0.5, 0.5, 1.5], [-0.5, 0.5, 1.5, 2.5]])
  })
})

describe('heatmapImage', () => {
  const linear: HeatmapAxis = { type: 'linear', d2c: v => typeof v === 'number' ? v : undefined, categories: null }
  // 1px a unit: x from −0.5 at 0px, y upward from 1.5 at 0px
  const xa = { c2p: (v: number) => (v + 0.5) * 10, length: 40 }
  const ya = { c2p: (v: number) => (1.5 - v) * 10, length: 20 }
  const color = (z: number) => [z, 0, 0, 1] as [number, number, number, number]
  const calc = heatmapCalc({ z: grid.z }, linear, linear)
  const view = { x: 0, y: 0, width: 40, height: 20 }
  /** A bitmap's pixels: red, alpha */
  const pixels = (rgba: Uint8ClampedArray) => Array.from({ length: rgba.length / 4 }, (_, i) => [rgba[4 * i], rgba[4 * i + 3]])

  it("evenly spaced, no gaps: plotly's `'fast'`, the bitmap (a pixel a cell, rows from the top: y up) stretched over the image", () => {
    const { bitmap, color: _, z: __, ...img } = heatmapImage(calc, { color }, xa, ya)!
    expect([img, bitmap && { ...bitmap, rgba: pixels(bitmap.rgba) }]).toEqual([
      { x: 0, y: 0, width: 40, height: 20, columns: 4, rows: 2, fast: true, smooth: false, xrev: false, yrev: true, colSpans: null, rowSpans: null, colExact: null, rowExact: null },
      // (the missing cell clear)
      { width: 4, height: 2, rgba: [[5, 255], [6, 255], [0, 0], [8, 255], [1, 255], [2, 255], [3, 255], [4, 255]] },
    ])
    expect(heatmapCells(heatmapImage(calc, { color }, xa, ya)!, view).map(c => [c.x, c.y, c.width, c.height, c.color])).toEqual([
      [0, 10, 10, 10, 'rgba(1,0,0,1)'], [10, 10, 10, 10, 'rgba(2,0,0,1)'], [20, 10, 10, 10, 'rgba(3,0,0,1)'], [30, 10, 10, 10, 'rgba(4,0,0,1)'],
      [0, 0, 10, 10, 'rgba(5,0,0,1)'], [10, 0, 10, 10, 'rgba(6,0,0,1)'], [30, 0, 10, 10, 'rgba(8,0,0,1)'],
    ])
  })

  it("`zsmooth: 'fast'`: the same bitmap, stretched smoothly", () => {
    const img = heatmapImage(calc, { color, zsmooth: 'fast' }, xa, ya)!
    expect([img.fast, img.smooth, img.bitmap?.width, img.bitmap?.height, heatmapCells(img, view).length]).toEqual([true, true, 4, 2, 7])
  })

  it("the bitmap's kept (`bitmaps`, by the axes' directions): a pan lays the heatmap out again, not its bitmap", () => {
    const bitmaps = new Map()
    const panned = { ...xa, c2p: (v: number) => (v + 0.5) * 10 - 25 }
    const reversed = { ...xa, c2p: (v: number) => 40 - (v + 0.5) * 10 }
    const [a, b, c] = [xa, panned, reversed].map(x => heatmapImage(calc, { color, bitmaps }, x, ya)!.bitmap)
    expect([a === b, a === c, [...bitmaps.keys()], pixels(c!.rgba).slice(0, 4)]).toEqual([true, false, ['01', '11'], [[8, 255], [0, 0], [6, 255], [5, 255]]])
  })

  it('gaps: each column (row) at screen pixels, less `xgap` / `ygap` (half, rounded down, before it)', () => {
    const img = heatmapImage(calc, { color, xgap: 3, ygap: 2 }, xa, ya)!
    expect([img.fast, img.colSpans, img.rowSpans, heatmapCells(img, view).slice(0, 2).map(c => [c.x, c.y, c.width, c.height])]).toEqual([
      false, [[1, 8], [11, 18], [21, 28], [31, 38]], [[1, 9], [11, 19]], [[1, 11, 7, 8], [11, 11, 7, 8]],
    ])
  })

  it("cells under a pixel wide: at pixels, one or none each (plotly's); `exact`, at their own edges (the loupe's)", () => {
    // (4 columns over 2.8px: 0.7px each; a gap of 1 between the rows)
    const thin = { ...xa, length: 2.8, c2p: (v: number) => (v + 0.5) * 0.7 }
    const img = heatmapImage(calc, { color, ygap: 1 }, thin, ya)!
    const r2 = (s: [number, number] | null) => s && s.map(v => Math.round(v * 100) / 100)
    const cols = (exact: boolean) => heatmapCells(img, view, exact).filter(c => c.y === 10).map(c => [r2([c.x, c.x + c.width]), c.z])
    expect([img.colSpans, img.colExact?.map(r2), cols(false), cols(true)]).toEqual([
      [[0, 1], [1, 1], [1, 2], [2, 3]].map(([a, b]) => b > a ? [a, b] : null),
      [[0, 0.7], [0.7, 1.4], [1.4, 2.1], [2.1, 2.8]],
      [[[0, 1], 1], [[1, 2], 3], [[2, 3], 4]],
      [[[0, 0.7], 1], [[0.7, 1.4], 2], [[1.4, 2.1], 3], [[2.1, 2.8], 4]],
    ])
  })

  it("panned: only the cells in view are drawn (`'fast'`: and one past each edge, for its smoothing)", () => {
    // (x shifted 25px left: columns 0 and 1 are past the axis's left end, 2 half in view, 3 in it, and the axis past them)
    const panned = { ...xa, c2p: (v: number) => (v + 0.5) * 10 - 25 }
    const zs = (img: ReturnType<typeof heatmapImage>) => heatmapCells(img!, view).map(c => c.z).sort((a, b) => a - b)
    expect([
      zs(heatmapImage(calc, { color, xgap: 1 }, panned, ya)),
      zs(heatmapImage(calc, { color }, panned, ya)),
      zs(heatmapImage(calc, { color, xgap: 1 }, xa, ya)),
    ]).toEqual([[3, 4, 8], [2, 3, 4, 6, 8], [1, 2, 3, 4, 5, 6, 8]])
  })
})

describe('colorRange', () => {
  const vals = [3, -1, undefined, 7]
  it("the values' extent, unless `zmin` < `zmax` are both set; `zmid` centers an auto range", () => {
    expect([
      colorRange(vals, {}),
      colorRange(vals, { min: 0, max: 10 }),
      // one alone: `zauto` stays on, and the extent wins
      colorRange(vals, { min: 0 }),
      colorRange(vals, { min: 0, max: 10, auto: true }),
      colorRange(vals, { mid: 5 }),
      colorRange(vals, { min: 0, max: 10, mid: 5 }),
      colorRange([4, 4], {}),
      colorRange([], {}),
    ]).toEqual([[-1, 7], [0, 10], [-1, 7], [-1, 7], [-1, 11], [0, 10], [3.5, 4.5], [-0.5, 0.5]])
  })
})

describe('layoutScene: heatmaps', () => {
  it("zoomed in: the cells in view are drawn, its `z` has all of them (a colorbar highlight's count)", () => {
    const s = scene([{ ...grid, xgap: 1 }], { xaxis: { range: [1.5, 3.5] } })
    const [mark] = s.heatmaps
    expect([heatmapCells(mark.image, s.plot).map(c => c.z).sort((a, b) => a - b), mark.z]).toEqual([[3, 4, 8], [[1, 2, 3, 4], [5, 6, undefined, 8]]])
  })

  it('autoranges to the cell bounds, unpadded; paints under bars and lines, whatever the order', () => {
    const s = scene([
      { type: 'scatter', x: [0, 3], y: [0, 1] },
      { type: 'bar', x: [1], y: [1] },
      grid,
    ])
    expect([s.xaxis.range, s.yaxis.range, marksInOrder(s).map(m => m.kind)]).toEqual([[-0.5, 3.5], [-0.5, 1.5], ['heatmap', 'bar', 'scatter']])
  })

  it("its axes' ticks default to outside (plotly `outerTicks`); it has no legend entry", () => {
    const ticked = (data: Trace[]) => [scene(data).xaxis.tickMarks?.segments.length ?? 0, scene(data).yaxis.tickMarks?.segments.length ?? 0]
    const line: Trace = { type: 'scatter', x: [0, 3], y: [0, 1] }
    expect([ticked([line]), ticked([grid, line]).map(n => n > 0)]).toEqual([[0, 0], [true, true]])
    // (two traces would show a legend; the heatmap doesn't count)
    expect(scene([grid, line], { showlegend: undefined }).legend).toBe(null)
  })

  it('a colorbar beside the plot: 30px of the scale, inside 10px pads, the plot narrowed to fit it', () => {
    const s = scene([{ ...grid, showscale: undefined }])
    const cb = s.colorbars[0]
    const { x, y, width, height } = s.plot
    expect([
      [cb.fill.x, cb.fill.width, cb.outline.y, cb.outline.height],
      [cb.fill.stops[0], cb.fill.stops[cb.fill.stops.length - 1]],
      cb.labels.map(l => l.lines[0]),
      // its background reaches the figure's right edge, less the margin's own 50px (the push is past that)
      [round(cb.bg.x + cb.bg.width) <= 500, width < 400],
    ]).toEqual([
      [x + round(1.02 * width + 10), 30, y + 10, height - 20],
      // `'RdBu'`, from the bottom up
      [{ offset: 0, color: 'rgb(5, 10, 172)', opacity: 1 }, { offset: 1, color: 'rgb(178, 10, 28)', opacity: 1 }],
      ['2', '4', '6', '8'],
      [true, true],
    ])
  })

  /** `grid` with its colorbar shown */
  const shown = (colorbar: ColorBar): HeatmapTrace => ({ ...grid, showscale: undefined, colorbar })

  it("`orientation: 'h'` under the plot, on the figure (`yref: 'container'`, `y: 0`): along its foot, the plot's bottom margin the requested one plus the bar's height; its labels under it, `xpad` in from the plot's ends", () => {
    const s = scene([shown({ orientation: 'h', yref: 'container', y: 0, yanchor: 'bottom', thickness: 10 })])
    const cb = s.colorbars[0]
    const { x, y, width, height } = s.plot
    expect({
      orientation: cb.orientation,
      foot: cb.bg.y + cb.bg.height,
      bottomMargin: 300 - (y + height),
      fill: [cb.fill.x, cb.fill.x + cb.fill.width, cb.fill.height],
      labels: cb.labels.map(l => l.lines[0]),
      under: cb.labels.every(l => l.box.top >= cb.fill.y + cb.fill.height),
      // (the stops run left to right, as up a vertical bar)
      stops: [cb.fill.stops[0].color, cb.fill.stops[cb.fill.stops.length - 1].color],
      plot: [x, width],
    }).toEqual({
      orientation: 'h',
      foot: 300,
      bottomMargin: 50 + cb.bg.height,
      fill: [x + 10, x + width - 10, 10],
      labels: ['2', '4', '6', '8'],
      under: true,
      stops: ['rgb(5, 10, 172)', 'rgb(178, 10, 28)'],
      // (no bar beside it: the plot keeps the requested margins' width)
      plot: [50, 400],
    })
  })

  it("`orientation: 'h'` over the plot (plotly's default place: `y` 1.02, anchored at its bottom), pushing the top margin; its title past its right end", () => {
    const s = scene([shown({ orientation: 'h', title: { text: 'Count' } })])
    const cb = s.colorbars[0]
    const { x, y, width } = s.plot
    expect({
      over: cb.bg.y + cb.bg.height <= y,
      pushed: y > 50,
      inside: cb.bg.y >= 0,
      fill: [cb.fill.x, cb.fill.height],
      // (the title, 'Count': 30px at the mock's 6 a character, 5px clear of the bar's end and of the background's, which
      // is 10px in from the plot's)
      title: cb.title && [cb.title.x, cb.title.lines],
      barEnd: cb.fill.x + cb.fill.width,
    }).toEqual({ over: true, pushed: true, inside: true, fill: [x + 10, 30], title: [x + width - 10 - 5 - 30, ['Count']], barEnd: x + width - 10 - 5 - 30 - 5 })
  })

  it("a vertical colorbar on the figure (`xref: 'container'`, `x: 1`, anchored at its right): at the figure's right edge, the plot's right margin the requested one plus its background's reach", () => {
    const s = scene([shown({ xref: 'container', x: 1 })])
    const cb = s.colorbars[0]
    const { x, width } = s.plot
    expect([round(cb.bg.x + cb.bg.width), 500 - (x + width)]).toEqual([500, 50 + 500 - cb.bg.x])
  })

  it("rejects a colorbar off plotly's range (-2 to 3 of the plot)", () => {
    const error = (colorbar: ColorBar) => {
      try { scene([{ ...grid, colorbar }]); return null } catch (e) { return e instanceof UnsupportedFeatureError ? e.attribute : e }
    }
    expect([error({ x: 3 }), error({ x: 3.5 }), error({ y: -2.5 })]).toEqual([null, 'heatmap.colorbar.x', 'heatmap.colorbar.y'])
  })
})

describe('hover: heatmaps', () => {
  // cells 100px square: column i centered at x 100 + 100i, row j at y 200 − 100j
  const at = (layout: Layout, data: Trace[] = [grid]) => {
    const m = scene(data, { hovermode: 'closest', ...layout }).hover
    return (x: number, y: number) => {
      const r = hoverPoints(m, { x, y })
      return r && r.points.map(p => {
        const { curveNumber, pointNumber, pointIndex, x, y, z, customdata, text } = eventPoint(p)
        return { cell: p.cell, labels: hoverLabels(r, m, measure).labels.map(l => l.nums.lines), event: { curveNumber, pointNumber, pointIndex, x, y, z, customdata, text } }
      })
    }
  }

  it("the cell under the pointer, anywhere over it: `x: …<br>y: …<br>z: …`; its event's `pointNumber` is `[row, column]`", () => {
    const hover = at({})
    expect(hover(149, 249)).toEqual([{
      cell: [0, 0],
      labels: [['x: 0', 'y: 0', 'z: 1']],
      event: { curveNumber: 0, pointNumber: [0, 0], pointIndex: [0, 0], x: 0, y: 0, z: 1, customdata: undefined, text: undefined },
    }])
    // a missing cell (plotly's): `NaN`, and the input's `null`
    expect(hover(331, 119)).toEqual([{
      cell: [1, 2],
      labels: [['x: 2', 'y: 1', 'z: NaN']],
      event: { curveNumber: 0, pointNumber: [1, 2], pointIndex: [1, 2], x: 2, y: 1, z: null, customdata: undefined, text: undefined },
    }])
  })

  it('missing cells: hovered, unless `hoverongaps: false`; nothing past the cells', () => {
    expect([
      at({}, [{ ...grid, hoverongaps: false }])(300, 100),
      at({}, [{ ...grid, hoverongaps: false }])(200, 100)?.map(p => p.cell),
      at({ xaxis: { range: [-1, 3.5] } })(60, 100),
    ]).toEqual([[], [[1, 1]], []])
  })

  it('`customdata` / `text` per cell; `text` follows the coordinates, prefixed `z: `', () => {
    const data: Trace[] = [{ ...grid, z: [[1, 2], [3, 4]], customdata: [['a', 'b'], ['c', 'd']], text: [['p', 'q'], ['r', 's']] }]
    // (2 × 2 cells: 200px wide, 100px high)
    const hover = at({}, data)
    expect(hover(350, 100)?.map(p => [p.cell, p.labels, p.event.customdata, p.event.text])).toEqual([[[1, 1], [['x: 1', 'y: 1', 'z: 4', 's']], 'd', 's']])
  })
})
