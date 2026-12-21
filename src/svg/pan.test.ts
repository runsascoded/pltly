import { describe, expect, it } from 'vitest'
import { ms2DateTime, panAxes, panRange, relayoutUpdate } from './pan'

const ms = (s: string) => Date.parse(`${s}Z`)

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

describe('panAxes', () => {
  it("`dragmode: 'pan'` pans every axis the layout has without `fixedrange`", () => {
    expect([
      panAxes({}),
      panAxes({ dragmode: 'zoom' }),
      panAxes({ dragmode: 'pan' }),
      panAxes({ dragmode: 'pan', yaxis: { fixedrange: true } }),
      panAxes({ dragmode: 'pan', xaxis: { fixedrange: true }, yaxis: { fixedrange: true } }),
      panAxes({ dragmode: 'pan', yaxis: { fixedrange: true }, yaxis2: { overlaying: 'y' } }),
    ]).toEqual([[], [], ['x', 'y'], ['x'], [], ['x', 'y2']])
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
