import { describe, expect, it } from 'vitest'
import type { AxisId, Layout } from './schema'
import { dragAxes, keptRanges, ms2DateTime, panKeys, panRange, relayoutUpdate, zoomBox, zoomCorners, zoomRanges, type ZoomBox } from './pan'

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
