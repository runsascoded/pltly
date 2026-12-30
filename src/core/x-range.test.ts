// In a zone that isn't UTC, where reading a date string as UTC (or a `Date` by its UTC parts) shows. Node applies a
// `process.env.TZ` set at runtime to later `Date` calls.
import { afterAll, describe, expect, it } from 'vitest'
import { homeXRange, sameXRange, wallClockDate, withXRange, xRangeKey, xRangeOf } from './x-range'

const prevTZ = process.env.TZ
process.env.TZ = 'America/New_York'
afterAll(() => {
  if (prevTZ === undefined) delete process.env.TZ
  else process.env.TZ = prevTZ
})

/** A `Date`'s local wall clock, as plotly's date strings write it. */
const local = (d: unknown) => {
  if (!(d instanceof Date)) throw new Error(`not a Date: ${String(d)}`)
  const p = (n: number, w = 2) => String(n).padStart(w, '0')
  return `${p(d.getFullYear(), 4)}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)}`
}

describe('`xRangeOf`', () => {
  it('reads a pan or zoom, a whole range, and autorange; `undefined` when x is left alone', () => {
    expect([
      xRangeOf({ 'xaxis.range[0]': 1.5, 'xaxis.range[1]': 7.25 }),
      xRangeOf({ 'xaxis.range': [2, 8] }),
      xRangeOf({ 'xaxis.autorange': true }),
      xRangeOf({ 'xaxis.autorange': true, 'yaxis.autorange': true }),
      xRangeOf({ 'yaxis.range[0]': 1, 'yaxis.range[1]': 2 }),
      xRangeOf({}),
      xRangeOf({ width: 500 }),
    ]).toEqual([[1.5, 7.25], [2, 8], null, null, undefined, undefined, undefined])
  })

  it('takes a missing end from `current` (plotly\'s axis-end drags), or leaves x alone without one', () => {
    expect([
      xRangeOf({ 'xaxis.range[1]': 9 }, [2, 8]),
      xRangeOf({ 'xaxis.range[0]': 3 }, [2, 8]),
      xRangeOf({ 'xaxis.range[1]': 9 }),
    ]).toEqual([[2, 9], [3, 8], undefined])
  })

  it('gives date strings as local `Date`s with their wall clock', () => {
    const range = xRangeOf({ 'xaxis.range[0]': '2024-01-03 12:34:56.789', 'xaxis.range[1]': '2024-07-04' })!
    expect(range.map(local)).toEqual(['2024-01-03 12:34:56.789', '2024-07-04 00:00:00.000'])
    // (New York: UTC-5 in January, UTC-4 in July)
    expect(range.map(d => (d as Date).getTime())).toEqual([Date.UTC(2024, 0, 3, 17, 34, 56, 789), Date.UTC(2024, 6, 4, 4)])
  })
})

describe('`wallClockDate`', () => {
  it('keeps years before 100', () => {
    const d = new Date(Date.UTC(2000, 0, 1))
    d.setUTCFullYear(42)
    expect(local(wallClockDate(d.getTime()))).toBe('0042-01-01 00:00:00.000')
  })
})

describe('`sameXRange`', () => {
  const jan = (day: number, h = 0) => new Date(2024, 0, day, h)
  it('compares numbers exactly, dates (`Date`s, date strings, epoch ms) to the ms, and `null` to itself', () => {
    expect([
      sameXRange([2, 8], [2, 8]),
      sameXRange([2, 8], [2, 8.5]),
      sameXRange(['2', '8'], [2, 8]),
      sameXRange([jan(3), jan(8)], [jan(3), jan(8)]),
      sameXRange(['2024-01-03', '2024-01-08'], [jan(3), jan(8)]),
      sameXRange([jan(3).getTime(), jan(8).getTime()], [jan(3), jan(8)]),
      sameXRange(['2024-01-03', '2024-01-08 01:00'], [jan(3), jan(8)]),
      sameXRange(['2024-01-03 00:00:00.0004', '2024-01-08'], [jan(3), jan(8)]),
      sameXRange(null, null),
      sameXRange(null, [2, 8]),
      sameXRange([2, 8], null),
      sameXRange(undefined, null),
      sameXRange(undefined, [2, 8]),
    ]).toEqual([true, false, true, true, true, true, false, true, true, false, false, false, false])
  })
})

describe('`withXRange`', () => {
  it('sets the x axis\' range (`Date`s as date strings) or autorange, over the layout\'s, with `extra`', () => {
    const layout = { height: 300, xaxis: { range: [0, 1], title: { text: 'x' } }, yaxis: { fixedrange: true } }
    expect([
      withXRange(layout, [2, 8]),
      withXRange(layout, [new Date(2024, 0, 3, 12, 30), '2024-01-08']),
      withXRange(layout, null, { uirevision: 'r1' }),
      withXRange({}, [1, 2]),
    ]).toEqual([
      { height: 300, xaxis: { range: [2, 8], autorange: false, title: { text: 'x' } }, yaxis: { fixedrange: true } },
      { height: 300, xaxis: { range: ['2024-01-03 12:30', '2024-01-08'], autorange: false, title: { text: 'x' } }, yaxis: { fixedrange: true } },
      { height: 300, xaxis: { range: undefined, autorange: true, title: { text: 'x' }, uirevision: 'r1' }, yaxis: { fixedrange: true } },
      { xaxis: { range: [1, 2], autorange: false } },
    ])
  })

  it('leaves the layout as is without a controlled range', () => {
    const layout = { xaxis: { range: [0, 1] } }
    expect(withXRange(layout, undefined)).toBe(layout)
  })
})

describe('`homeXRange`', () => {
  it("the layout's own x range, which a double-click takes a controlled x back to; `null` without a whole one, or autoranging", () => {
    const d = new Date(2024, 0, 2)
    expect([
      homeXRange({ xaxis: { range: [3, 7] } }),
      homeXRange({ xaxis: { range: ['2024-01-02', d] } }),
      homeXRange({ xaxis: { range: [3, 7], autorange: true } }),
      homeXRange({ xaxis: { range: [3, null] } }),
      homeXRange({ xaxis: { range: [3, NaN] } }),
      homeXRange({ xaxis: {} }),
      homeXRange({}),
      homeXRange(undefined),
    ]).toEqual([[3, 7], ['2024-01-02', d], null, null, null, null, null, null])
  })
})

describe('`xRangeKey`', () => {
  it('is the same for the same range, however it\'s given', () => {
    expect([
      xRangeKey([2, 8]) === xRangeKey([2, 8]),
      xRangeKey([new Date(2024, 0, 3), new Date(2024, 0, 8, 6)]) === xRangeKey(['2024-01-03', '2024-01-08 06:00']),
      xRangeKey([2, 8]) === xRangeKey([2, 9]),
      xRangeKey(null),
      xRangeKey(undefined),
    ]).toEqual([true, true, false, 'null', undefined])
  })
})
