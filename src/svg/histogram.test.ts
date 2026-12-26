import { describe, expect, test } from 'vitest'
import { autoBin, binHistograms, type HistogramInput } from './histogram'
import type { HistogramTrace } from './schema'

const input = (index: number, x: number[], trace: Partial<HistogramTrace> = {}): HistogramInput => ({
  index,
  trace: { type: 'histogram', x, ...trace },
  orientation: 'v',
  axes: 'xy',
  posAxis: 'x',
  pos: x,
  shown: true,
})

describe('autoBin', () => {
  test('whole numbers: unit bins, each number mid-bin', () => {
    expect(autoBin([1, 2, 2, 3, 3, 3], 0)).toEqual({ start: 0.5, end: 3.5, size: 1, dataSpan: 2 })
  })
  test('`nbins`: a nice size near the span over it', () => {
    expect(autoBin([0.3, 9.7], 4)).toEqual({ start: 0, end: 10, size: 5, dataSpan: 9.399999999999999 })
  })
  test('a given size', () => {
    expect(autoBin([0.3, 4.1, 9.7], 0, 2)).toEqual({ start: 0, end: 10, size: 2, dataSpan: 9.399999999999999 })
  })
  test('no numbers: none', () => {
    expect(autoBin([undefined], 0)).toBe(null)
  })
})

describe('binHistograms', () => {
  test('counts in given bins: empty ones at the ends dropped, inner ones kept; one-valued bins hover as the value', () => {
    expect(binHistograms([input(0, [1, 1, 2, 5], { xbins: { start: 0, end: 6, size: 1 } })], 'group').get(0)).toEqual({
      p: [1.5, 2.5, 3.5, 4.5, 5.5],
      s: [2, 1, 0, 0, 1],
      pts: [[0, 1], [2], [], [], [3]],
      ph: [[1, 1], [2, 2], [3.5, 3.5], [4.5, 4.5], [5, 5]],
    })
  })
  test("bins' hover spans: rounded to the data's precision, the right edge a digit in", () => {
    expect(binHistograms([input(0, [0.13, 0.47, 1.21, 1.88], { xbins: { start: 0, end: 2, size: 1 } })], 'group').get(0)?.ph).toEqual([[0, 0.9], [1, 1.9]])
  })
  test('one bin: its width (whole numbers: half a unit below a tick, 1.5 to 3.5)', () => {
    expect(binHistograms([input(0, [3, 3], { xbins: { size: 2 } })], 'group').get(0)).toEqual({ p: [2.5], s: [2], pts: [[0, 1]], ph: [[3, 3]], width1: 2 })
  })
  test("`histnorm: 'percent'`, `cumulative` (no hover spans)", () => {
    const x = [1, 2, 2, 3]
    const bins = { xbins: { start: 0.5, end: 3.5, size: 1 } }
    expect(binHistograms([input(0, x, { ...bins, histnorm: 'percent' })], 'group').get(0)?.s).toEqual([25, 50, 25])
    expect(binHistograms([input(0, x, { ...bins, cumulative: { enabled: true } })], 'group').get(0)).toEqual({ p: [1, 2, 3], s: [1, 3, 4], pts: [[0], [1, 2], [3]] })
    expect(binHistograms([input(0, x, { ...bins, cumulative: { enabled: true, direction: 'decreasing', currentbin: 'exclude' } })], 'group').get(0)?.s).toEqual([3, 1])
  })
  test("`histfunc: 'avg'` over the other coordinate; an empty bin's mean is dropped", () => {
    const h = { ...input(0, [1, 1, 3], { xbins: { start: 0.5, end: 3.5, size: 1 }, histfunc: 'avg' }), counter: [10, 20, 6] }
    expect(binHistograms([h], 'group').get(0)).toEqual({ p: [1, 3], s: [15, 6], pts: [[0, 1], [2]], ph: [[1, 1], [3, 3]] })
  })
  test('stacked histograms on one pair of axes share bins (the first `nbinsx`); overlaid ones bin alone', () => {
    const a = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(v => v + 0.5)
    const b = [20.5, 22.5]
    const traces = [input(0, a, { nbinsx: 2 }), input(1, b)]
    const sizes = (mode: 'stack' | 'overlay') => [...binHistograms(traces, mode).values()].map(r => r.p.length > 1 ? r.p[1] - r.p[0] : r.width1)
    expect(sizes('stack')).toEqual([20, 20])
    expect(sizes('overlay')).toEqual([5, 2])
  })
})
