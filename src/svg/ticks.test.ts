import { describe, it, expect } from 'vitest'
import { ticks as d3Ticks } from 'd3-array'
import { utcMonth } from 'd3-time'
import { autoRange, computeTicks, computeTicksWithState, dateToMs, hoverLabelText, msToDate, syncRoundRange, templateNumberFormat, type TickAxisConfig } from './ticks'

/** Date-axis ticks with values rendered as plotly date strings, for readable expectations. */
function dateTicks(cfg: Omit<TickAxisConfig, 'type'>): { values: string[], labels: string[] } {
  const { values, labels } = computeTicks({ ...cfg, type: 'date' })
  return { values: values.map(msToDate), labels }
}

function withTZ<T>(tz: string, fn: () => T): T {
  const orig = process.env.TZ
  process.env.TZ = tz
  try {
    return fn()
  } finally {
    if (orig === undefined) delete process.env.TZ
    else process.env.TZ = orig
  }
}

describe('dateToMs / msToDate', () => {
  it('reads wall-clock components as UTC, ignoring any TZ suffix (like plotly)', () => {
    expect(dateToMs('2024-03-10')).toBe(Date.UTC(2024, 2, 10))
    expect(dateToMs('2026-04-21 10:52:00')).toBe(Date.UTC(2026, 3, 21, 10, 52))
    expect(dateToMs('2026-04-21T10:52:30.5Z')).toBe(Date.UTC(2026, 3, 21, 10, 52, 30, 500))
    expect(dateToMs('2026-04-21T10:52-04:00')).toBe(Date.UTC(2026, 3, 21, 10, 52))
    expect(dateToMs('2024-02')).toBe(Date.UTC(2024, 1, 1))
  })

  it('rejects malformed and out-of-range dates', () => {
    expect(() => dateToMs('03/10/2024')).toThrow('pltly/svg: unparseable date "03/10/2024"')
    expect(() => dateToMs('2023-02-29')).toThrow('pltly/svg: invalid date "2023-02-29"')
  })

  it('formats the shortest plotly date string', () => {
    expect([
      Date.UTC(2024, 0, 1),
      Date.UTC(2024, 0, 1, 12),
      Date.UTC(2024, 0, 1, 12, 0, 30),
      Date.UTC(2024, 0, 1, 12, 0, 30, 250),
    ].map(msToDate)).toEqual([
      '2024-01-01',
      '2024-01-01 12:00',
      '2024-01-01 12:00:30',
      '2024-01-01 12:00:30.25',
    ])
  })
})

describe('autoRange', () => {
  it('pads 5% of axis length each side', () => {
    // span 100 over 90% of 300px → 100/270 per px, 15px pad each side
    expect(autoRange([0, 100], 300)).toEqual([-100 / 270 * 15, 100 + 100 / 270 * 15])
  })

  it('unpadded extent is the range', () => {
    expect(autoRange([3, 97], 300, false)).toEqual([3, 97])
  })

  it("rangemode 'tozero' pins 0 unpadded, pads the far end", () => {
    expect(autoRange([3, 97], 300, true, 'tozero')).toEqual([0, 97 + 97 / 285 * 15])
    expect(autoRange([-50, -10], 300, true, 'tozero')).toEqual([-50 - 50 / 285 * 15, 0])
  })

  it("rangemode 'nonnegative' clamps a padded-below-zero start to 0", () => {
    expect(autoRange([3, 97], 300, true, 'nonnegative')).toEqual([0, 97 + 97 / 285 * 15])
    expect(autoRange([-5, -1], 300, true, 'nonnegative')).toEqual([0, 1])
  })

  it('degenerate extents', () => {
    expect(autoRange([5, 5], 300)).toEqual([4, 6])
    expect(autoRange([5, 5], 300, true, 'tozero')).toEqual([0, 5 / 0.95])
    expect(autoRange([0, 0], 300, true, 'tozero')).toEqual([0, 1])
  })
})

describe('computeTicks: linear', () => {
  it('auto ticks: count from length (x ≈ 80px/tick, y ≈ 40px/tick)', () => {
    expect(computeTicks({ range: [0, 10], length: 600 })).toEqual({
      values: [0, 2, 4, 6, 8, 10],
      labels: ['0', '2', '4', '6', '8', '10'],
      range: [0, 10],
      dtick: 2,
    })
    expect(computeTicks({ range: [0, 10], length: 250 }).values).toEqual([0, 5, 10])
    expect(computeTicks({ range: [0, 10], length: 250, letter: 'y' }).values).toEqual([0, 2, 4, 6, 8, 10])
  })

  it('autoranged extent with tozero', () => {
    const t = computeTicks({ extent: [3, 97], length: 300, letter: 'y', rangemode: 'tozero' })
    expect([t.values, t.labels]).toEqual([
      [0, 20, 40, 60, 80, 100],
      ['0', '20', '40', '60', '80', '100'],
    ])
  })

  it('default number format: SI-ish suffixes (B for 1e9), U+2212 minus, no suffix on 0', () => {
    expect(computeTicks({ range: [0, 25_000], length: 400 }).labels).toEqual(['0', '5k', '10k', '15k', '20k', '25k'])
    expect(computeTicks({ range: [0, 2.5e9], length: 300, letter: 'y' }).labels).toEqual(['0', '0.5B', '1B', '1.5B', '2B', '2.5B'])
    expect(computeTicks({ range: [-37, 12], length: 300, letter: 'y' }).labels).toEqual(['−30', '−20', '−10', '0', '10'])
    expect(computeTicks({ range: [0, 0.07], length: 300, letter: 'y' }).labels).toEqual(['0', '0.01', '0.02', '0.03', '0.04', '0.05', '0.06', '0.07'])
  })

  it("exponentformat 'none' → plain digits, thousands-separated past 4 digits", () => {
    expect(computeTicks({ range: [0, 125_000], length: 300, letter: 'y', exponentformat: 'none' }).labels)
      .toEqual(['0', '20,000', '40,000', '60,000', '80,000', '100,000', '120,000'])
  })

  it('d3-format tickformats used by consumers', () => {
    const labels = (tickformat: string, range: [number, number], dtick?: number) =>
      computeTicks({ range, length: 300, letter: 'y', tickformat, dtick }).labels
    expect(labels('.0%', [-0.4, 0.8])).toEqual(['−40%', '−20%', '0%', '20%', '40%', '60%', '80%'])
    expect(labels('+.0%', [-0.5, 0.5], 0.25)).toEqual(['−50%', '−25%', '+0%', '+25%', '+50%'])
    expect(labels('~s', [0, 2.5e6])).toEqual(['0', '500k', '1M', '1.5M', '2M', '2.5M'])
    expect(labels('.2s', [0, 48_000])).toEqual(['0.0', '10k', '20k', '30k', '40k'])
    expect(labels(',.0f', [0, 125_000])).toEqual(['0', '20,000', '40,000', '60,000', '80,000', '100,000', '120,000'])
  })

  it('explicit dtick + tick0', () => {
    expect(computeTicks({ range: [0, 30], length: 600, dtick: 5, tick0: 2.5 }).values).toEqual([2.5, 7.5, 12.5, 17.5, 22.5, 27.5])
  })

  it("float-drift-free stepping (plotly's `increment`)", () => {
    expect(computeTicks({ range: [0, 1], length: 600, dtick: 0.1 }).values)
      .toEqual([0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1])
  })

  it('reversed range → ticks in axis order', () => {
    expect(computeTicks({ range: [100, 0], length: 300, letter: 'y' }).values).toEqual([100, 80, 60, 40, 20, 0])
  })

  it('array ticks: in-range only; ticktext by index, else formatted value', () => {
    expect(computeTicks({ range: [0, 10], length: 600, tickvals: [-1, 1, 2, 3, 11], ticktext: ['neg', 'one'] })).toEqual({
      values: [1, 2, 3],
      labels: ['one', '2', '3'],
      range: [0, 10],
      dtick: null,
    })
    expect(computeTicks({ range: [0, 2.2], length: 600, tickvals: [0, 0.5, 1.25, 2] }).labels).toEqual(['0', '0.5', '1.25', '2'])
  })
})

describe('computeTicks: date', () => {
  it('auto: years', () => {
    expect(dateTicks({ range: ['2019-01-01', '2024-06-01'], length: 600 })).toEqual({
      values: ['2019-01-01', '2020-01-01', '2021-01-01', '2022-01-01', '2023-01-01', '2024-01-01'],
      labels: ['2019', '2020', '2021', '2022', '2023', '2024'],
    })
    expect(dateTicks({ range: ['2019-01-01', '2024-06-01'], length: 300 }).labels).toEqual(['2020', '2022', '2024'])
  })

  it('auto: months, weeks (on Sundays), hours — year/date "head" shown only when it changes', () => {
    expect(dateTicks({ range: ['2023-11-15', '2025-01-10'], length: 600 }).labels)
      .toEqual(['Jan 2024', 'Mar 2024', 'May 2024', 'Jul 2024', 'Sep 2024', 'Nov 2024', 'Jan 2025'])
    expect(dateTicks({ range: ['2024-01-01', '2024-03-01'], length: 600 })).toEqual({
      values: ['2024-01-14', '2024-01-28', '2024-02-11', '2024-02-25'],
      labels: ['Jan 14<br>2024', 'Jan 28', 'Feb 11', 'Feb 25'],
    })
    expect(dateTicks({ range: ['2024-01-01 18:00', '2024-01-02 06:00'], length: 600 }).labels)
      .toEqual(['18:00<br>Jan 1, 2024', '20:00', '22:00', '00:00<br>Jan 2, 2024', '02:00', '04:00', '06:00'])
  })

  it("explicit 'M<n>' dtick + tickformat", () => {
    expect(dateTicks({ range: ['2023-01-01', '2024-06-01'], length: 600, dtick: 'M3', tickformat: "%b '%y" }).labels)
      .toEqual(["Jan '23", "Apr '23", "Jul '23", "Oct '23", "Jan '24", "Apr '24"])
    expect(dateTicks({ range: ['2019-01-01', '2024-01-01'], length: 600, dtick: 'M12', tickformat: '%Y' }).labels)
      .toEqual(['2019', '2020', '2021', '2022', '2023', '2024'])
  })

  it("'M<n>' counts months continuously from tick0 (2000-01), not per-year like d3's `utcMonth.every`", () => {
    const range: [string, string] = ['2019-01-01', '2021-01-01']
    expect(dateTicks({ range, length: 600, dtick: 'M5' }).values)
      .toEqual(['2019-03-01', '2019-08-01', '2020-01-01', '2020-06-01', '2020-11-01'])
    // d3-time: month-of-year % 5 === 0, resetting each January → a different lattice
    expect(utcMonth.every(5)!.range(new Date(dateToMs(range[0])), new Date(dateToMs(range[1]))).map(d => msToDate(+d)))
      .toEqual(['2019-01-01', '2019-06-01', '2019-11-01', '2020-01-01', '2020-06-01', '2020-11-01'])
  })

  it('month-end tick0 stays on month-ends (plotly `incrementMonth`)', () => {
    expect(dateTicks({ range: ['2024-01-15', '2024-05-15'], length: 600, dtick: 'M1', tick0: '2024-01-31' }).values)
      .toEqual(['2024-01-31', '2024-02-29', '2024-03-31', '2024-04-30'])
  })

  it("non-canonical tick0 forces day precision ('d' tickround)", () => {
    expect(dateTicks({ range: ['2021-01-01', '2024-01-01'], length: 600, dtick: 'M12', tick0: '2015-07-01' }).labels)
      .toEqual(['Jul 1<br>2021', 'Jul 1<br>2022', 'Jul 1<br>2023'])
  })

  it('numeric week dtick defaults tick0 to a Sunday', () => {
    expect(dateTicks({ range: ['2024-01-01', '2024-02-01'], length: 600, dtick: 7 * 86_400_000 }).values)
      .toEqual(['2024-01-07', '2024-01-14', '2024-01-21', '2024-01-28'])
  })

  it('array ticks without ticktext get one extra field of precision', () => {
    expect(dateTicks({ range: ['2024-01-01', '2024-12-31'], length: 600, tickvals: ['2024-01-01', '2024-07-15 12:00'] }).labels)
      .toEqual(['Jan 1, 2024', '12:00<br>Jul 15, 2024'])
  })

  it('is independent of the host timezone', () => {
    const cfg: Omit<TickAxisConfig, 'type'> = { range: ['2026-04-21 10:52:00', '2026-04-21 22:52:00'], length: 600 }
    const expected = {
      values: ['2026-04-21 12:00', '2026-04-21 14:00', '2026-04-21 16:00', '2026-04-21 18:00', '2026-04-21 20:00', '2026-04-21 22:00'],
      labels: ['12:00<br>Apr 21, 2026', '14:00', '16:00', '18:00', '20:00', '22:00'],
    }
    for (const tz of ['UTC', 'America/New_York', 'Pacific/Chatham']) {
      expect(withTZ(tz, () => dateTicks(cfg))).toEqual(expected)
    }
  })
})

describe('tickprefix / ticksuffix', () => {
  const ax: TickAxisConfig = { range: [0, 40], length: 400, dtick: 10, tickprefix: '~', ticksuffix: '%' }
  const labels = (c: Partial<TickAxisConfig>) => computeTicks({ ...ax, ...c }).labels
  it("on every tick by default; `'first'` / `'last'` / `'none'` pick ticks, one setting defaulting the other (plotly `show_dflt`)", () => {
    expect([
      labels({}),
      labels({ showticksuffix: 'last' }),
      labels({ showtickprefix: 'first', showticksuffix: 'none' }),
      labels({ showtickprefix: 'all', showticksuffix: 'first' }),
    ]).toEqual([
      ['~0%', '~10%', '~20%', '~30%', '~40%'],
      ['0', '10', '20', '30', '~40%'],
      ['~0', '10', '20', '30', '40'],
      ['~0%', '~10', '~20', '~30', '~40'],
    ])
  })
  it('not on array ticks, with or without `ticktext`', () => {
    expect([labels({ tickvals: [10, 20], ticktext: ['ten'] })]).toEqual([['ten', '20']])
  })
  it("hover labels get them unless `'none'`; matched `ticktext` doesn't; dates and categories do", () => {
    const hover = (c: Partial<TickAxisConfig>, v: number) => hoverLabelText(computeTicksWithState({ ...ax, ...c }).state, v)
    expect([
      hover({}, 12.5),
      hover({ showticksuffix: 'first' }, 12.5),
      hover({ showticksuffix: 'none' }, 12.5),
      hover({ showtickprefix: 'all', showticksuffix: 'none' }, 12.5),
      hover({ tickvals: [10], ticktext: ['ten'] }, 10),
      hover({ tickvals: [10], ticktext: ['ten'] }, 15),
      hover({ type: 'category', categories: ['a', 'b'], range: [-0.5, 1.5], dtick: undefined }, 1),
      hover({ type: 'date', range: ['2024-01-01', '2024-03-01'], dtick: undefined, tickprefix: undefined, ticksuffix: ' UTC' }, Date.UTC(2024, 1, 3)),
    ]).toEqual(['~12.5%', '~12.5%', '12.5', '~12.5', 'ten', '~15%', '~b%', 'Feb 3, 2024 UTC'])
  })
})

describe('computeTicks: category', () => {
  const cats = (n: number) => Array.from({ length: n }, (_, i) => `C${String(i + 1).padStart(2, '0')}`)
  const cat = (cfg: Partial<TickAxisConfig> & { length: number, categories: string[] }) =>
    computeTicks({ type: 'category', range: [-0.5, cfg.categories.length - 0.5], ...cfg })

  it('one label per category while they fit (`nt = length / bigFont(tickfont.size)`)', () => {
    // 6 categories over 400px: nt = 400 / 14 ≈ 28.6 → rough step 0.21 → dtick 1
    expect(cat({ length: 400, categories: ['a', 'b', 'c', 'd', 'e', 'f'] })).toEqual({
      values: [0, 1, 2, 3, 4, 5],
      labels: ['a', 'b', 'c', 'd', 'e', 'f'],
      range: [-0.5, 5.5],
      dtick: 1,
    })
  })

  it('thins crowded categories to every k-th (`dtick = ceil(rough)`)', () => {
    // 60 over 520px: nt = 520 / 14 ≈ 37.1 → rough 1.62 → every 2nd, from the first
    const t = cat({ length: 520, categories: cats(60) })
    expect([t.dtick, t.values.length, t.values.slice(0, 3), t.labels.slice(0, 3), t.labels[29]]).toEqual([2, 30, [0, 2, 4], ['C01', 'C03', 'C05'], 'C59'])
    // a 20px tick font: bigFont 24 → nt ≈ 21.7 → rough 2.77 → every 3rd
    const big = cat({ length: 520, categories: cats(60), tickfontSize: 20 })
    expect([big.dtick, big.values.slice(0, 3), big.labels.slice(0, 3)]).toEqual([3, [0, 3, 6], ['C01', 'C04', 'C07']])
  })

  it('no ticks outside the category list; reversed ranges run backwards', () => {
    const abc = ['a', 'b', 'c', 'd', 'e', 'f']
    expect(cat({ length: 400, categories: abc, range: [-3, 10] }).values).toEqual([0, 1, 2, 3, 4, 5])
    expect(cat({ length: 400, categories: abc, range: [5.5, -0.5] })).toEqual({
      values: [5, 4, 3, 2, 1, 0],
      labels: ['f', 'e', 'd', 'c', 'b', 'a'],
      range: [5.5, -0.5],
      dtick: 1,
    })
  })

  it("range by category name, explicit `dtick`/`tick0`, and hover text (the category's name)", () => {
    const abc = ['a', 'b', 'c', 'd', 'e', 'f']
    const t = cat({ length: 400, categories: abc, range: ['b', 'e'], dtick: 2, tick0: 1 })
    expect([t.range, t.values, t.labels]).toEqual([[1, 4], [1, 3], ['b', 'd']])
    const { state } = computeTicksWithState({ type: 'category', length: 400, categories: abc, range: [-0.5, 5.5] })
    expect([hoverLabelText(state, 2), hoverLabelText(state, 2.4), hoverLabelText(state, 9)]).toEqual(['c', 'c', ''])
  })
})

describe('computeTicks: minor', () => {
  const { log, LN10 } = Math
  it("`'auto'`: 5 per major interval, fitted to divide it; none at the major ticks", () => {
    const t = computeTicks({ range: [0, 10], length: 300, letter: 'y', minor: {} })
    expect([t.values, t.minor]).toEqual([
      [0, 2, 4, 6, 8, 10],
      [0.5, 1, 1.5, 2.5, 3, 3.5, 4.5, 5, 5.5, 6.5, 7, 7.5, 8.5, 9, 9.5],
    ])
    // 3 per 5 rounds to 2s, which don't divide 5: half of it instead (plotly's rule for 5 over 2)
    expect(computeTicks({ range: [0, 10], length: 600, dtick: 5, minor: { nticks: 3 } }).minor).toEqual([2.5, 7.5])
  })

  it("log: every digit under powers of 10 (apvd's `minor: { dtick: 'D1' }`, and `'auto'`'s fit)", () => {
    const digits = [2, 3, 4, 5, 6, 7, 8, 9]
    const expected = [...digits.map(d => log(d) / LN10), ...digits.map(d => 1 + log(d) / LN10)]
    expect([
      computeTicks({ type: 'log', range: [0, 2], length: 300, letter: 'y', dtick: 1, minor: { dtick: 'D1' } }).minor,
      computeTicks({ type: 'log', range: [0, 2], length: 300, letter: 'y', dtick: 1, minor: {} }).minor,
    ]).toEqual([expected, expected])
  })

  it("`'array'`: the `tickvals` in range, at major ticks too", () => {
    expect(computeTicks({ range: [0, 10], length: 600, minor: { tickvals: [-1, 2, 3, 4, 11] } }).minor).toEqual([2, 3, 4])
  })
})

describe("d3-array `ticks` is not plotly's tick selection (why `autoTicks` is extracted)", () => {
  it('plotly rounds the rough step *up* to 2/5/10; d3 rounds to the nearest', () => {
    // nticks 10 over [0, 12] → rough step 1.2: plotly → 2, d3 → 1
    expect(computeTicks({ range: [0, 12], length: 600, nticks: 10 }).values).toEqual([0, 2, 4, 6, 8, 10, 12])
    expect(d3Ticks(0, 12, 10)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
  })
})

describe("formats d3 rejects (plotly's `adjustFormat` turns `+.1f` into `~+.1f`)", () => {
  it('show the number as is (plotly `noFormat`): tick and hover labels (with `−`), templates', () => {
    const { ticks, state } = computeTicksWithState({ range: [-4, 4], length: 300, dtick: 2, tickformat: '+.1f' })
    expect([
      ticks.labels,
      hoverLabelText(state, -2.5),
      hoverLabelText(computeTicksWithState({ range: [-4, 4], length: 300 }).state, 1.25, '+.1f'),
      templateNumberFormat('+.1f')(-2.5),
      templateNumberFormat('+.1f')(3),
    ]).toEqual([['−4', '−2', '0', '2', '4'], '−2.5', '1.25', '-2.5', '3'])
  })
})

describe('syncRoundRange (`syncround`): the range that puts round values at the main axis\'s ticks', () => {
  const main = (values: number[], range: [number, number], dtick: number | string = Math.abs(values[1] - values[0])) => ({ values, range, dtick })
  it('lines up the zeros, with the smallest step of 1, 2, 2.5 or 5 × 10ⁿ the data fits in', () => {
    // 0 at the bottom of both: 37.3 needs a step of at least 37.3 / 5.5 → 10
    expect(syncRoundRange(main([0, 10, 20, 30, 40, 50], [0, 55]), [0, 37.3])).toEqual({ range: [0, 55], step: 10 })
    // y goes below 0, so y2 does too, by as much: 9 / 4.8 → 2
    expect(syncRoundRange(main([-10, 0, 10, 20, 30, 40], [-12, 48]), [0, 9])).toEqual({ range: [-2.4, 9.6], step: 2 })
    // 9.2M / 1.05 → 10M... and 2.5 × 10ⁿ steps
    expect(syncRoundRange(main([0, 200, 400, 600, 800], [0, 840]), [0, 9.2e6])).toEqual({ range: [0, 10.5e6], step: 2.5e6 })
  })
  it("without a zero on the main axis's ticks, centers the data as near as the steps allow", () => {
    // [0, 37] in steps of 10, over 5 intervals: [-10, 40] (middle 15) beats [0, 50] (25)
    expect(syncRoundRange(main([100, 120, 140, 160, 180, 200], [100, 200]), [0, 37])).toEqual({ range: [-10, 40], step: 10 })
    // y's 0 at its top (reversed): y2's values grow up the plot, so its 0 can't be there; 0 lands on y's 50
    expect(syncRoundRange(main([50, 40, 30, 20, 10, 0], [55, 0]), [0, 37])).toEqual({ range: [-5, 50], step: 10 })
  })
  it("`null` for ticks that aren't evenly spaced", () => {
    expect([
      syncRoundRange(main([0], [-1, 1], 1), [0, 5]),
      syncRoundRange(main([0, 1, 2], [0, 2], 'D1'), [0, 5]),
    ]).toEqual([null, null])
  })
})
