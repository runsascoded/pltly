import { describe, expect, it } from 'vitest'
import type { AxisId, Layout, Trace } from './schema'
import { keptRanges, LABEL_BAND_MIN, ms2DateTime, panKeys, panRange, pinchFrom, pinchRange, relayoutUpdate, wheelZoom, withinBounds, zoomAbout, zoomBox, zoomCorners, zoomRanges, type ZoomBox } from './pan'
import { dragAxes, zoomAxes } from './movable'
import { layoutScene } from './scene'
import { xLabelBand } from './pan'
import type { MeasureText } from './legend'

const ms = (s: string) => Date.parse(`${s}Z`)

describe('panKeys / keptRanges (plotly `applyUIRevisions`, per axis)', () => {
  const panned: Partial<Record<AxisId, [number, number]>> = { x: [2, 8], y: [1, 4] }
  /** The axes whose pan, made under `before`, still shows under `after`. */
  const kept = (before: Layout, after: Layout) => Object.keys(keptRanges({ keys: panKeys(before), ranges: panned }, panKeys(after)) ?? {})
  const base: Layout = { uirevision: 'static', xaxis: {}, yaxis: { uirevision: 1 } }
  it("an axis keeps its pan until its own `uirevision` (default: the layout's) or its `range` / `autorange` changes", () => {
    expect([
      kept(base, { ...base }),
      kept(base, { ...base, yaxis: { uirevision: 2 } }),
      kept(base, { ...base, yaxis: { uirevision: 1, range: [0, 100] } }),
      kept(base, { ...base, uirevision: 'other' }),
      kept(base, { ...base, xaxis: { autorange: true } }),
      kept({ xaxis: { uirevision: 'x' } }, { uirevision: 'new', xaxis: { uirevision: 'x' } }),
      kept({}, { yaxis2: { overlaying: 'y' } }),
    ]).toEqual([['x', 'y'], ['x'], ['x'], ['y'], ['y'], ['x'], ['x', 'y']])
  })
})

describe('panRange', () => {
  it('x: dragging right shows earlier values; y: dragging down shows higher ones', () => {
    expect([
      panRange([0, 10], 'x', 50, 500),
      panRange([0, 10], 'x', -50, 500),
      panRange([0, 10], 'y', 50, 500),
      panRange([100, 200], 'y2', -25, 250),
    ]).toEqual([[-1, 9], [1, 11], [1, 11], [90, 190]])
  })
})

describe('withinBounds: `minallowed` / `maxallowed` during a drag', () => {
  it('shifts a range back in at its span, and no wider than the bounds; one end bounded, the other free', () => {
    expect([
      withinBounds([2, 5], [1, 10]),
      withinBounds([-1, 2], [1, 10]),
      withinBounds([8, 12], [1, 10]),
      withinBounds([0, 12], [1, 10]),
      withinBounds([-50, -40], [1, null]),
      withinBounds([95, 120], [null, 100]),
      withinBounds([-5, 200], [0, null]),
      withinBounds([3, 4], undefined),
    ]).toEqual([[2, 5], [1, 4], [6, 10], [1, 10], [1, 11], [75, 100], [0, 205], [3, 4]])
  })

  it('a reversed range stays reversed', () => {
    expect([withinBounds([2, -1], [1, 10]), withinBounds([12, 0], [1, 10])]).toEqual([[4, 1], [10, 1]])
  })
})

describe('dragAxes', () => {
  it("a drag pans or zooms (plotly's default) every axis the layout has without `fixedrange`", () => {
    expect([
      dragAxes({}),
      dragAxes({ dragmode: 'zoom' }),
      dragAxes({ dragmode: false }),
      dragAxes({ dragmode: 'select' }),
      dragAxes({ dragmode: 'pan' }),
      dragAxes({ dragmode: 'pan', yaxis: { fixedrange: true } }),
      dragAxes({ dragmode: 'pan', xaxis: { fixedrange: true }, yaxis: { fixedrange: true } }),
      dragAxes({ yaxis: { fixedrange: true }, yaxis2: { overlaying: 'y' } }),
    ]).toEqual([['x', 'y'], ['x', 'y'], [], [], ['x', 'y'], ['x'], [], ['x', 'y2']])
  })
})

describe('wheel zoom (plotly `dragbox#zoomWheel`)', () => {
  it('a factor of exp(deltaY / 200), deltaY clamped to ±20: down zooms out, up zooms in', () => {
    expect([wheelZoom(100), wheelZoom(20), wheelZoom(-20), wheelZoom(-100), wheelZoom(0)]).toEqual([Math.exp(0.1), Math.exp(0.1), Math.exp(-0.1), Math.exp(-0.1), 1])
  })
  it('zooms about the pointer: the value under it stays', () => {
    // pointer at 1/4 of [0, 8]: the value 2 stays where it was
    expect(zoomAbout([0, 8], 0.25, 0.5)).toEqual([1, 5])
    expect(zoomAbout([0, 8], 0.25, 2)).toEqual([-2, 14])
    expect(zoomAbout([10, 20], 1, 0.5)).toEqual([15, 20])
  })
  it("zooms every axis the layout has without `fixedrange`, whatever the `dragmode`", () => {
    expect(zoomAxes({ dragmode: false, yaxis2: {} })).toEqual(['x', 'y', 'y2'])
    expect(zoomAxes({ xaxis: { fixedrange: true }, yaxis2: { fixedrange: true } })).toEqual(['y'])
  })
})

describe('pinchRange: two fingers on x', () => {
  // x in [0, 100] over 400px: 4px per unit
  it('the midpoint pans: both fingers moved 40px right show values 10 lower', () => {
    expect(pinchRange([0, 100], [100, 300], [140, 340], 400)).toEqual([-10, 90])
  })
  it('spreading zooms in about the midpoint, and the values under the fingers stay under them', () => {
    // fingers at x=25 and x=75 (100px, 300px) spread to 0px and 400px: the range becomes [25, 75]
    expect(pinchRange([0, 100], [100, 300], [0, 400], 400)).toEqual([25, 75])
    // pinching in zooms out
    expect(pinchRange([0, 100], [100, 300], [150, 250], 400)).toEqual([-50, 150])
  })
  it("fingers stacked vertically (spacing under 24px) only pan; spacing that drops under it doesn't jump", () => {
    // (the midpoint moves 60px: 15 units; the spacing's growth is ignored)
    expect(pinchRange([0, 100], [200, 210], [240, 290], 400)).toEqual([-15, 85])
    expect(pinchRange([0, 100], [100, 148], [124, 124], 400)).toEqual(pinchRange([0, 100], [100, 148], [112, 136], 400))
  })
  it('`from`: the spacing the zoom counts from (`null`: they only pan)', () => {
    // (spread from 200px to 400px, zoomed as from 216)
    expect(pinchRange([0, 100], [100, 300], [0, 400], 400, 216)).toEqual([23, 77])
    expect(pinchRange([0, 100], [100, 300], [0, 400], 400, null)).toEqual([0, 100])
    expect(pinchRange([0, 100], [100, 300], [140, 340], 400, null)).toEqual([-10, 90])
  })
})

describe('pinchFrom: when two fingers pinch, and the spacing their zoom counts from', () => {
  it('within 8% of their distance apart, they only pan', () => {
    expect([pinchFrom(100, 92.1, 92.1), pinchFrom(100, 107.9, 107.9)]).toEqual([null, null])
  })
  it('past it, the zoom starts at its edge, however far the move went', () => {
    expect([pinchFrom(100, 108, 108), pinchFrom(100, 150, 150), pinchFrom(100, 50, 50)]).toEqual([108, 108, 92])
  })
  it('fingers turning about each other keep their distance: they pan, though their spacing along x changes', () => {
    // (100px apart along x, turned to 45°: 70.7px along x)
    expect(pinchFrom(100, 100, 70.7)).toBe(null)
  })
  it('fingers apart diagonally: the dead zone by their distance, the zoom along x', () => {
    // (60px along x, 80 along y: 100 apart; spread to 75 and 100, 125 apart: x's zoom counts from 108% of 60)
    expect(pinchFrom(100, 125, 75)).toBeCloseTo(64.8, 9)
  })
})

describe('zoomBox / zoomRanges (plotly `dragbox#zoomMove`, `zoomAxRanges`)', () => {
  const size = [400, 200] as const
  const box = (end: [number, number], x = true, y = true) => zoomBox([100, 100], end, size, x, y)
  it('along x, along y, or both; under `MINDRAG` px, nothing; clamped to the plot area', () => {
    expect([
      box([105, 103]),
      box([200, 105]),
      box([104, 160]),
      box([150, 150]),
      box([500, -50]),
      box([150, 150], true, false),
      box([150, 150], false, true),
      box([200, 105], false, true),
    ]).toEqual<ZoomBox[]>([
      { l: 100, r: 100, t: 103, b: 103, mode: '' },
      { l: 100, r: 200, t: 0, b: 200, mode: 'x' },
      { l: 0, r: 400, t: 100, b: 160, mode: 'y' },
      { l: 100, r: 150, t: 100, b: 150, mode: 'xy' },
      { l: 100, r: 400, t: 0, b: 100, mode: 'xy' },
      { l: 100, r: 150, t: 0, b: 200, mode: 'x' },
      { l: 0, r: 400, t: 100, b: 150, mode: 'y' },
      { l: 100, r: 100, t: 105, b: 105, mode: '' },
    ])
  })

  it("each axis's range shrinks to the box's part of it (y from the bottom), for the axes its mode zooms", () => {
    const ranges = { x: [0, 40], y: [0, 10], y2: [100, 200] } as const
    expect([
      zoomRanges({ l: 100, r: 200, t: 0, b: 200, mode: 'x' }, ranges, ['x', 'y', 'y2'], size),
      zoomRanges({ l: 100, r: 300, t: 50, b: 150, mode: 'xy' }, ranges, ['x', 'y2'], size),
      zoomRanges({ l: 0, r: 400, t: 0, b: 100, mode: 'y' }, ranges, ['x', 'y'], size),
      zoomRanges({ l: 0, r: 0, t: 0, b: 0, mode: '' }, ranges, ['x', 'y'], size),
    ]).toEqual([{ x: [10, 20] }, { x: [10, 30], y2: [125, 175] }, { y: [5, 10] }, {}])
  })

  it("constrained (the panel's x and y share a `scaleanchor` group): past `MINZOOM` either way, both, the box stretched to the plot's aspect", () => {
    const constrained = (end: [number, number]) => zoomBox([100, 100], end, size, true, true, true)
    expect([
      constrained([110, 105]),
      constrained([200, 110]),
      constrained([40, 100]),
      constrained([104, 60]),
      constrained([90, 160]),
    ]).toEqual<ZoomBox[]>([
      { l: 100, r: 100, t: 105, b: 105, mode: '' },
      { l: 100, r: 200, t: 100, b: 150, mode: 'xy' },
      { l: 40, r: 100, t: 100, b: 130, mode: 'xy' },
      { l: 100, r: 180, t: 60, b: 100, mode: 'xy' },
      { l: -20, r: 100, t: 100, b: 160, mode: 'xy' },
    ])
  })

  it('axes linked to the zoomed ones zoom by as much, about their centers', () => {
    const ranges = { x: [0, 40], y: [0, 10], x2: [0, 100], y2: [10, 20] } as const
    expect([
      zoomRanges({ l: 100, r: 200, t: 50, b: 150, mode: 'xy' }, ranges, ['x', 'y'], size, { x: ['x2'], y: [] }),
      zoomRanges({ l: 0, r: 400, t: 50, b: 150, mode: 'y' }, ranges, ['x', 'y'], size, { x: ['x2'], y: ['y2'] }),
    ]).toEqual([{ x: [10, 20], y: [2.5, 7.5], x2: [37.5, 62.5] }, { y: [2.5, 7.5], y2: [12.5, 17.5] }])
  })

  it("corner marks, as plotly's", () => {
    expect([
      zoomCorners({ l: 100, r: 200, t: 0, b: 200, mode: 'x' }, [100, 100]),
      zoomCorners({ l: 100, r: 150, t: 100, b: 150, mode: 'xy' }, [100, 100]),
    ]).toEqual([
      'M99.5,79.5h-3v41h3ZM200.5,79.5h3v41h-3Z',
      'M96.5,109.5h3v-10h10v-3h-13ZM153.5,109.5h-3v-10h-10v-3h13ZM153.5,140.5h-3v10h-10v3h13ZM96.5,140.5h3v10h10v3h-13Z',
    ])
  })
})

describe('ms2DateTime (plotly `Lib.ms2DateTime`, full precision)', () => {
  it('drops a zero time, then zero seconds, then trailing zeros of the fraction', () => {
    expect([
      ms2DateTime(ms('2024-03-15T00:00:00')),
      ms2DateTime(ms('2024-03-15T06:30:00')),
      ms2DateTime(ms('2024-03-15T06:30:12')),
      ms2DateTime(ms('2024-03-15T06:30:12.5')),
      ms2DateTime(ms('2024-03-15T06:30:12.345')),
      ms2DateTime(ms('2024-03-15T06:30:12.345') + 0.67),
      ms2DateTime(ms('0999-12-31T23:00:00')),
    ]).toEqual([
      '2024-03-15',
      '2024-03-15 06:30',
      '2024-03-15 06:30:12',
      '2024-03-15 06:30:12.5',
      '2024-03-15 06:30:12.345',
      '2024-03-15 06:30:12.3457',
      '0999-12-31 23:00',
    ])
  })
})

describe('relayoutUpdate', () => {
  it("plotly's keys; date axes as date strings, others as numbers", () => {
    expect(relayoutUpdate({ x: [ms('2024-01-01T00:00:00'), ms('2024-02-01T12:00:00')], y2: [1.5, 4] }, { x: 'date', y: 'linear', y2: 'linear' })).toEqual({
      'xaxis.range[0]': '2024-01-01',
      'xaxis.range[1]': '2024-02-01 12:00',
      'yaxis2.range[0]': 1.5,
      'yaxis2.range[1]': 4,
    })
  })
})

describe("xLabelBand: an x axis's tick labels, where one finger pans x", () => {
  const measure: MeasureText = (text, font) => ({ width: text.length * 6, height: font.size, ascent: 10, descent: 3 })
  const scene = (layout: Layout, data: Trace[] = [{ type: 'scatter', x: [0, 10], y: [0, 1] }]) =>
    layoutScene(data, { width: 500, height: 300, margin: { l: 50, r: 50, t: 50, b: 50 }, showlegend: false, ...layout }, { width: 500, height: 300, measureText: measure })
  /** The band, and the labels' extent (top and bottom), rounded */
  const band = (layout: Layout, data?: Trace[]) => {
    const s = scene(layout, data)
    const b = xLabelBand(s, 'x')
    const boxes = s.xaxis.ticks.flatMap(t => t.label ? [t.label.box] : [])
    const r = (v: number) => Math.round(v * 100) / 100
    return b && { band: { x: r(b.x), y: r(b.y), width: r(b.width), height: r(b.height) }, labels: [r(Math.min(...boxes.map(l => l.top))), r(Math.max(...boxes.map(l => l.bottom)))] }
  }

  it('from the plot area\'s bottom past the labels, 32px at least, as wide as the axis and its labels', () => {
    const b = band({})!
    // (the plot area: x 50..450, y 50..250; the labels under it, within its width, and within 32px less 12)
    expect(b.labels[0] > 250 && b.labels[1] + 12 < 250 + LABEL_BAND_MIN).toBe(true)
    expect(b.band).toEqual({ x: 50, y: 250, width: 400, height: LABEL_BAND_MIN })
    // (labels 3 lines tall, under a plot area to y 200: past them by 12px; under one to 250, to the figure's bottom)
    const xaxis = { tickvals: [0, 5, 10], ticktext: ['a<br>b<br>c', 'd<br>e<br>f', 'g<br>h<br>i'] }
    const tall = band({ xaxis, margin: { l: 50, r: 50, t: 50, b: 100 } })!
    expect([tall.band.y, tall.band.height, tall.band.height > LABEL_BAND_MIN]).toEqual([200, Math.round((tall.labels[1] + 12 - 200) * 100) / 100, true])
    expect([band({ xaxis })!.band.y, band({ xaxis })!.band.height]).toEqual([250, 50])
  })

  it("an x axis along a panel under another (`anchor: 'y2'`): from that panel's bottom", () => {
    const b = band({ xaxis: { anchor: 'y2' }, yaxis: { domain: [0.4, 1] }, yaxis2: { domain: [0, 0.3] } }, [
      { type: 'scatter', x: [0, 10], y: [0, 1] },
      { type: 'scatter', x: [0, 10], y: [0, 1], yaxis: 'y2' },
    ])!
    expect(b.band.y).toBe(250)
  })

  it('none without labels', () => {
    expect(band({ xaxis: { showticklabels: false } })).toBe(null)
  })
})
