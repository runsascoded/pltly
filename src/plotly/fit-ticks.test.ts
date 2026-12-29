import { describe, expect, it } from 'vitest'
import { fittedXTicks, fitTicks, fitValue, fitXTicks, HOUR_LABELS, hourLabel, hourTicks, monthTicks, TICK_NUDGE, xAxisFit, yearTicks, type FitTicksAxis } from './fit-ticks'

const DAY = 86_400_000

const years = (first: number, last: number, width: number, span?: number) => yearTicks(first, last, width, span).ticktext.join(' ')

describe('fitTicks', () => {
  const options = [{ step: 1, label: (i: number) => `slot ${i}` }, { step: 2, start: 1, label: (i: number) => `${i}` }]
  it('takes the first option that fits, or the last', () => {
    expect(fitTicks(4, 240, options)).toEqual({ idxs: [0, 1, 2, 3], text: ['slot 0', 'slot 1', 'slot 2', 'slot 3'] })
    expect(fitTicks(4, 200, options)).toEqual({ idxs: [1, 3], text: ['1', '3'] })
    expect(fitTicks(4, 10, options)).toEqual({ idxs: [1, 3], text: ['1', '3'] })
  })
  it('measures labels, and keeps `gap` and `minSpacing`', () => {
    const count = (opts: Parameters<typeof fitTicks>[3]) => fitTicks(4, 200, options, opts).idxs.length
    expect([count({ measure: () => 44 }), count({ measure: () => 44, gap: 7 }), count({ measure: () => 1, minSpacing: 51 })]).toEqual([4, 2, 2])
  })
})

describe('yearTicks', () => {
  it('labels every year where they fit, else every 2nd, 5th … on round years', () => {
    expect(years(2004, 2024, 700)).toBe("'04 '05 '06 '07 '08 '09 '10 '11 '12 '13 '14 '15 '16 '17 '18 '19 '20 '21 '22 '23 '24")
    expect(years(2004, 2024, 330)).toBe("'04 '06 '08 '10 '12 '14 '16 '18 '20 '22 '24")
    expect(years(2004, 2024, 250)).toBe("'05 '10 '15 '20")
    expect(years(2014, 2024, 330)).toBe("'14 '15 '16 '17 '18 '19 '20 '21 '22 '23 '24")
  })
  it('spells out the first tick and the new century’s first, on an axis spanning two', () => {
    expect(years(1975, 2024, 330)).toBe("1975 '80 '85 '90 '95 2000 '05 '10 '15 '20")
    expect(years(1975, 2024, 250)).toBe("1980 '90 2000 '10 '20")
    expect(years(1932, 2024, 1100, 95)).toBe("1935 '40 '45 '50 '55 '60 '65 '70 '75 '80 '85 '90 '95 2000 '05 '10 '15 '20")
    expect(years(1932, 2024, 330, 95)).toBe("1940 '50 '60 '70 '80 '90 2000 '10 '20")
  })
  it('returns the ticked years, and at least one however narrow', () => {
    expect(yearTicks(1975, 2024, 250).tickvals).toEqual([1980, 1990, 2000, 2010, 2020])
    expect(yearTicks(2001, 2004, 30).tickvals).toEqual([2002, 2004])
  })
  it('returns no ticks for an empty range (`last` before `first`)', () => {
    expect(yearTicks(2026, 2025, 300)).toEqual({ tickvals: [], ticktext: [] })
  })
})

describe('hourTicks', () => {
  const hours = (width: number) => hourTicks(width).text.join(' ')
  it('labels every hour on wide plots, fewer and shorter on narrow ones', () => {
    expect(hours(1100)).toBe('12a 1a 2a 3a 4a 5a 6a 7a 8a 9a 10a 11a 12p 1p 2p 3p 4p 5p 6p 7p 8p 9p 10p 11p')
    expect(hours(380)).toBe('12a 2a 4a 6a 8a 10a 12p 2p 4p 6p 8p 10p')
    expect(hours(330)).toBe('12a 2 4 6 8 10 12p 2 4 6 8 10')
    expect(hours(250)).toBe('12a 3a 6a 9a 12p 3p 6p 9p')
  })
  it('hourLabel', () => {
    expect(HOUR_LABELS.join(' ')).toBe(hours(1100))
    expect([0, 1, 11, 12, 13, 23].map(h => hourLabel(h, true))).toEqual(['12a', '1', '11', '12p', '1', '11'])
  })
})

const utc = (y: number, m = 1, d = 1) => Date.UTC(y, m - 1, d)
const range = (first: number, last: number) => Array.from({ length: last - first + 1 }, (_, i) => first + i)
const months = (first: [number, number], n: number) => Array.from({ length: n }, (_, i) => {
  const m = first[0] * 12 + first[1] - 1 + i
  return `${Math.floor(m / 12)}-${String(m % 12 + 1).padStart(2, '0')}-01`
})

describe('xAxisFit', () => {
  const bars = (x: unknown[], extra = {}) => [{ type: 'bar', x, ...extra }]
  it('a year axis: integer years on a linear axis, padded half a bar each side when there are bars', () => {
    expect(xAxisFit(bars(range(2001, 2026)), undefined)).toEqual({ kind: 'year', lo: 2000.5, hi: 2026.5, key: 'year:2001:2026' })
    expect(xAxisFit([{ type: 'scatter', x: range(2001, 2026) }], {})).toEqual({ kind: 'year', lo: 2001, hi: 2026, key: 'year:2001:2026' })
    // numeric strings, as plotly reads them; the axis' range
    expect(xAxisFit(bars(['2001', '2002', '2004']), { range: [2000, 2010] })).toEqual({ kind: 'year', lo: 2000, hi: 2010, key: 'year:2001:2004' })
    // other x axes' and hidden traces' values don't count
    expect(xAxisFit([...bars(range(2001, 2003)), { x: [1, 2], xaxis: 'x2' }, { x: [1, 2], visible: 'legendonly' }], undefined)?.key).toBe('year:2001:2003')
  })
  it('a date axis two months or longer, hovered as coarsely as its values: Jan 1s, month starts, days, times', () => {
    // half the shortest gap (Feb 2025's 28 days) pads each side
    expect(xAxisFit(bars(months([2024, 1], 24)), undefined)).toEqual({ kind: 'date', lo: utc(2024) - 14 * DAY, hi: utc(2025, 12) + 14 * DAY, hoverformat: '%b %Y', key: `date:${utc(2024)}:${utc(2025, 12)}` })
    const hoverformat = (x: unknown[], axis?: FitTicksAxis) => xAxisFit([{ x }], axis)?.hoverformat
    expect([
      hoverformat([new Date(2001, 0, 1), new Date(2026, 0, 1)]),
      hoverformat(['2024-01-01', '2024-03-15']),
      hoverformat(['2024-01-01 06:00', '2024-03-15']),
      // the app's own
      hoverformat(['2024-01-01 06:00', '2024-03-15'], { hoverformat: '%Y-%m-%d' }),
    ]).toEqual(['%Y', '%b %-d, %Y', '%b %-d, %Y, %H:%M', undefined])
  })
  it("null where the app set ticks, or the axis isn't years or long enough dates", () => {
    const years = bars(range(2001, 2026))
    const noX = { type: 'bar', y: [1, 2] }
    expect([
      ...['tickmode', 'tickvals', 'ticktext', 'dtick', 'nticks'].map(k => xAxisFit(years, { [k]: k === 'tickmode' ? 'auto' : 1 })),
      xAxisFit(years, { type: 'category' }),
      xAxisFit(years, { type: 'log' }),
      xAxisFit(bars(range(2001, 2026), { orientation: 'h' }), undefined),
      xAxisFit(bars(range(1, 10)), undefined),
      xAxisFit(bars([2001, 2001.5]), undefined),
      xAxisFit(bars(['a', 'b']), undefined),
      xAxisFit([noX], undefined),
      xAxisFit([{ x: ['2024-01-01', '2024-02-15'] }], undefined),
    ]).toEqual(Array(13).fill(null))
  })
})

describe('monthTicks', () => {
  const labels = (lo: number, hi: number, width: number) => monthTicks(lo, hi, width).ticktext.join(' ')
  it("months where they fit (the year on Januaries and the first tick), else years", () => {
    // 24 months over 1000px: 41.7px each, under "Jan '24" + "Feb" (44px): every 2nd month
    expect(labels(utc(2024), utc(2025, 12, 31), 1000)).toBe("Jan '24 Mar May Jul Sep Nov Jan '25 Mar May Jul Sep Nov")
    // 300px: 12.5px a month; every 3rd (37.5px) is under "Jan '24" + "Apr", every 6th fits
    expect(labels(utc(2024), utc(2025, 12, 31), 300)).toBe("Jan '24 Jul Jan '25 Jul")
    // starting mid-year: the first tick has its year
    expect(labels(utc(2024, 5, 15), utc(2025, 4, 30), 1000)).toBe("Jun '24 Jul Aug Sep Oct Nov Dec Jan '25 Feb Mar Apr")
    // 1995–2026 over 330px: years, every 5th, and the full year at the start of each century
    expect(labels(utc(1995), utc(2026, 12, 31), 330)).toBe("1995 2000 '05 '10 '15 '20 '25")
  })
  it('tick values are month starts, as date strings', () => {
    expect(monthTicks(utc(2024), utc(2025, 12, 31), 300).tickvals).toEqual(['2024-01-01', '2024-07-01', '2025-01-01', '2025-07-01'])
    expect(monthTicks(utc(2024, 3, 2), utc(2024, 3, 30), 300)).toEqual({ tickvals: [], ticktext: [] })
  })
})

describe('fitXTicks / fittedXTicks', () => {
  const years = [{ type: 'bar', x: range(2001, 2026) }]
  it('fits the axis, unrotated, nudged past the hovered values plotly would label with their text', () => {
    // 330px for 26 years: every 5th (as on a phone). Each tick is nudged past the hovered values plotly would label
    // with its text (1/10000 of the 26-year range)
    const nudge = 26 * TICK_NUDGE
    expect(fittedXTicks(years, undefined, 330)).toEqual({
      tickmode: 'array',
      tickangle: 0,
      tickvals: [2005, 2010, 2015, 2020, 2025].map(y => y + nudge),
      ticktext: ["'05", "'10", "'15", "'20", "'25"],
    })
    expect(nudge).toBeGreaterThan(26 / 10000)
    expect(fittedXTicks(years, undefined, 700)?.ticktext.join(' ')).toBe("'02 '04 '06 '08 '10 '12 '14 '16 '18 '20 '22 '24 '26")
    expect(fittedXTicks(years, undefined, 800)?.tickvals).toEqual(range(2001, 2026).map(y => y + nudge))
    // dates: date strings, nudged by as many ms, and the hover format
    expect(fittedXTicks([{ type: 'bar', x: months([2024, 1], 24) }], undefined, 300)).toEqual({
      tickmode: 'array',
      tickangle: 0,
      // the range, Jan 2024 to Dec 2025 and 14 days each side (728 days), / 5000: 3h 29m 39.84s
      tickvals: ['2024-01-01 03:29:39.840', '2024-07-01 03:29:39.840', '2025-01-01 03:29:39.840', '2025-07-01 03:29:39.840'],
      ticktext: ["Jan '24", 'Jul', "Jan '25", 'Jul'],
      hoverformat: '%b %Y',
    })
    expect(fittedXTicks(years, { tickvals: [2001] }, 800)).toBe(null)
  })
  it('over a zoomed range: refits the years shown', () => {
    const fit = xAxisFit(years, undefined)!
    expect(fitXTicks(fit, 330, [2009.5, 2014.5])?.ticktext.join(' ')).toBe("'10 '11 '12 '13 '14")
    expect(['2009.5', 2014.5, '', 'x'].map(v => fitValue(fit, v))).toEqual([2009.5, 2014.5, NaN, NaN])
    // dates as plotly's relayout gives them: a year over 330px is 27.5px a month, and every 2nd month (55px)
    // clears "Jan '24" + "Feb" (44px)
    const dates = xAxisFit([{ type: 'bar', x: months([2016, 1], 120) }], undefined)!
    const zoom = ['2024-01-01', '2024-12-31 23:59:59.999'].map(v => fitValue(dates, v)) as [number, number]
    expect(zoom).toEqual([utc(2024), utc(2025) - 1])
    expect(fitXTicks(dates, 330, zoom)?.ticktext.join(' ')).toBe("Jan '24 Mar May Jul Sep Nov")
  })
  it('zoomed to under two months: none (the dates\' own ticks, by day or week), as unzoomed', () => {
    const dates = xAxisFit([{ type: 'bar', x: months([2016, 1], 120) }], undefined)!
    const [mar10, apr14, may9] = [Date.UTC(2024, 2, 10), Date.UTC(2024, 3, 14), Date.UTC(2024, 4, 9)]
    expect([fitXTicks(dates, 600, [mar10, apr14]), fitXTicks(dates, 600, [mar10, may9])?.ticktext]).toEqual([null, ["Apr '24", 'May']])
  })
})
