import { describe, expect, it } from 'vitest'
import { seriesFractions, seriesTraces, type PlotSeries, type SeriesBarTrace, type SeriesTrace, type SeriesTracesOpts } from './series-traces'

const X = [2022, 2023, 2024]
const SERIES: PlotSeries[] = [
  { name: 'Rail', color: '#00f', values: [1000, 3000, null] },
  { name: 'Bus', color: '#f00', values: [3000, 1000, 2000] },
]
const PLOT = { plotWidth: 300, plotHeight: 200 }
const traces = (opts: SeriesTracesOpts) => seriesTraces(X, SERIES, opts)
/** Bar charts' traces, read as bars. */
const bars = (ts: SeriesTrace[]) => ts as SeriesBarTrace[]
/** The label attributes of each trace. */
const labels = (opts: SeriesTracesOpts) => bars(traces(opts).traces).map(t => [t.text, t.textposition, t.textangle])

describe('seriesFractions', () => {
  it("of each x's total, or each series' peak", () => {
    expect(seriesFractions(SERIES, 'total')).toEqual([[0.25, 0.75, null], [0.75, 0.25, 1]])
    expect(seriesFractions(SERIES, 'peak')).toEqual([[1 / 3, 1, null], [1, 1 / 3, 2 / 3]])
    expect(seriesFractions([{ ...SERIES[0], values: [0, 0] }], 'total')).toEqual([[0, 0]])
    expect(seriesFractions([], 'total')).toEqual([])
  })
})

describe('seriesTraces', () => {
  it('lines: counts, hover showing both', () => {
    expect(traces({ mode: 'lines', value: 'n', unit: ' riders' })).toEqual({
      traces: SERIES.map(({ name, color, values }, k) => ({
        type: 'scatter', mode: 'lines+markers', connectgaps: true, name, x: X, y: values,
        customdata: [[[1000, 0.25], [3000, 0.75], [null, null]], [[3000, 0.75], [1000, 0.25], [2000, 1]]][k],
        hovertemplate: `%{customdata[0]:,.0f} riders (%{customdata[1]:.1%})<extra>${name}</extra>`,
        line: { color, width: 2 }, marker: { color, size: 5 },
      })),
      barmode: 'stack',
      yaxis: { tickformat: '~s', rangemode: 'tozero' },
      labels: 'off',
      unfit: [],
      labelOptions: [{ mode: 'off' }, { mode: 'in', off: 'lines' }, { mode: 'out', off: 'lines' }],
    })
  })

  it('bars: mode and value set `barmode`, `y` and the y axis', () => {
    const summary = (opts: SeriesTracesOpts) => {
      const { traces: ts, barmode, yaxis } = traces(opts)
      return [ts.map(t => t.type), barmode, ts[0].y, yaxis.tickformat, yaxis.range]
    }
    expect([
      summary({ mode: 'stack', value: 'n' }),
      summary({ mode: 'stack', value: 'pct' }),
      summary({ mode: 'group', value: 'pct' }),
      summary({ mode: 'stack', value: 'pct', pctOf: 'peak' }),
    ]).toEqual([
      [['bar', 'bar'], 'stack', [1000, 3000, null], '~s', undefined],
      [['bar', 'bar'], 'stack', [0.25, 0.75, null], '.0%', [0, 1]],
      [['bar', 'bar'], 'group', [0.25, 0.75, null], '.0%', undefined],
      [['bar', 'bar'], 'stack', [1 / 3, 1, null], '.0%', undefined],
    ])
  })

  it('labels inside: across their bars, turned along ones too narrow for that, or none', () => {
    expect(traces({ mode: 'stack', value: 'n', labels: 'in' }).uniformtext).toEqual({ mode: 'hide', minsize: 8 })
    expect(labels({ mode: 'stack', value: 'pct', labels: 'in' })).toEqual([[['25%', '75%', ''], 'inside', 0], [['75%', '25%', '100%'], 'inside', 0]])
    // "100%" is 23.9px at 8px, and 3px on each side; a line, 9.8 and 6
    const at = (plotWidth: number) => {
      const r = traces({ mode: 'stack', value: 'pct', labels: 'in', plotWidth, plotHeight: 200 })
      return [r.labels, r.unfit, bars(r.traces)[0].textangle]
    }
    expect([112, 111, 60, 59].map(at)).toEqual([['in', [], 0], ['in', [], -90], ['in', [], -90], ['off', ['in'], undefined]])
  })

  it('labels above grouped bars, with room over the tallest', () => {
    const { traces: all, yaxis } = traces({ mode: 'group', value: 'n', labels: 'out', ...PLOT })
    const ts = bars(all)
    expect(labels({ mode: 'group', value: 'n', labels: 'out', ...PLOT })).toEqual([[['1k', '3k', ''], 'outside', 0], [['3k', '1k', '2k'], 'outside', 0]])
    expect(ts.map(t => t.cliponaxis)).toEqual([false, false])
    // plotly would shrink a label by its width before it's turned
    expect(ts.map(t => t.constraintext)).toEqual(['none', 'none'])
    // 19px over a 3000-high bar, and 2%
    expect(yaxis.range).toEqual([0, 3000 * 200 / 181 * 1.02])
    expect(bars(traces({ mode: 'group', value: 'n', labels: 'out' }).traces).map(t => t.textposition)).toEqual(['none', 'none'])
  })

  it("stacks' totals, as annotations; `bargap` narrows the bars", () => {
    const totals = (opts: Partial<SeriesTracesOpts>) => traces({ mode: 'stack', value: 'n', labels: 'out', ...PLOT, ...opts }).annotations?.map(a => [a.x, a.y, a.text, a.textangle])
    expect(totals({})).toEqual([[2022, 4000, '4k', '0'], [2023, 4000, '4k', '0'], [2024, 2000, '2k', '0']])
    // "4k" is 13.5px: the bars are 13.6px wide, then 13.3 (one line, rotated), then 12.5 (those that fit)
    expect([{ plotWidth: 51 }, { plotWidth: 50 }, { plotWidth: 50, bargap: 0.25 }].map(o => totals(o)?.map(a => a[3]))).toEqual([['0', '0', '0'], ['-90', '-90', '-90'], ['0', '0', '0']])
  })
})

describe('labels on narrow bars', () => {
  // a morning peak and an evening shoulder, over 24 hours
  const HOURS = Array.from({ length: 24 }, (_, h) => `${h}`)
  const TOTALS = [28, 17, 14, 13, 27, 94, 237, 413, 620, 411, 215, 165, 152, 146, 157, 180, 193, 202, 169, 120, 89, 76, 68, 49]
  const HOURLY: PlotSeries[] = [
    { name: 'a', color: '#00f', values: TOTALS.map(v => v * 600) },
    { name: 'b', color: '#f00', values: TOTALS.map(v => v * 400) },
  ]
  const hourly = (opts: Partial<SeriesTracesOpts>, series = HOURLY) => seriesTraces(HOURS, series, { mode: 'stack', value: 'n', plotHeight: 280, bargap: 0.15, ...opts })
  /** The labels drawn above bars: each stack's annotation, or each trace's non-empty texts, by x. */
  const above = ({ traces, annotations }: ReturnType<typeof seriesTraces>) => annotations
    ? annotations.map(a => [a.x, a.text])
    : bars(traces).map(t => t.text!.flatMap((s, i) => s ? [[HOURS[i], s]] : []))

  it('stacks: the totals that clear their neighbors, when a label inside cannot fit', () => {
    const r = hourly({ labels: 'in', plotWidth: 330 })
    expect([r.labels, r.unfit, r.uniformtext]).toEqual(['out', ['in'], undefined])
    expect(above(r)).toEqual([['0', '28k'], ['2', '14k'], ['8', '620k'], ['17', '202k'], ['22', '68k']])
    expect(r.yaxis.range).toEqual([0, 620_000 * 280 / 261 * 1.02])
    expect(r.annotations!.map(a => a.textangle)).toEqual(['0', '0', '0', '0', '0'])
  })

  it("grouped: the bars' own texts, so they follow their trace", () => {
    const r = hourly({ mode: 'group', labels: 'out', plotWidth: 330 })
    expect([r.labels, r.unfit, r.annotations]).toEqual(['out', ['in'], undefined])
    expect(above(r)).toEqual([
      [['0', '17k'], ['4', '16k'], ['5', '56k'], ['8', '372k'], ['11', '99k'], ['14', '94k'], ['17', '121k'], ['19', '72k'], ['21', '46k'], ['23', '29k']],
      [],
    ])
    expect(bars(r.traces).map(t => [t.textposition, t.textangle, t.constraintext, t.cliponaxis])).toEqual([['outside', 0, 'none', false], ['outside', 0, 'none', false]])
  })

  it('100% stacks offer no totals: none', () => {
    const r = hourly({ value: 'pct', labels: 'in', plotWidth: 330 })
    expect([r.labels, r.unfit, r.annotations, bars(r.traces).map(t => t.textposition)]).toEqual(['off', ['in'], undefined, ['none', 'none']])
    expect(r.labelOptions).toEqual([{ mode: 'off' }, { mode: 'in', off: 'narrow' }, { mode: 'out', off: 'total' }])
  })

  it('label options: all three, with why each unavailable one is', () => {
    expect([
      hourly({ labels: 'in', plotWidth: 330 }).labelOptions,
      hourly({ labels: 'in', plotWidth: 1000 }).labelOptions,
      hourly({ mode: 'lines', plotWidth: 1000 }).labelOptions,
    ]).toEqual([
      [{ mode: 'off' }, { mode: 'in', off: 'narrow' }, { mode: 'out' }],
      [{ mode: 'off' }, { mode: 'in' }, { mode: 'out' }],
      [{ mode: 'off' }, { mode: 'in', off: 'lines' }, { mode: 'out', off: 'lines' }],
    ])
  })

  it('reports what cannot fit whichever labels are asked for', () => {
    expect((['off', 'in', 'out'] as const).map(l => { const r = hourly({ labels: l, plotWidth: 330 }); return [r.labels, r.unfit] })).toEqual([['off', ['in']], ['out', ['in']], ['out', ['in']]])
    expect((['off', 'in', 'out'] as const).map(l => { const r = hourly({ labels: l, plotWidth: 1000 }); return [r.labels, r.unfit] })).toEqual([['off', []], ['in', []], ['out', []]])
  })

  it('above is unfit too when every label would leave the plot', () => {
    // 24 hours in 50px: "620k" is 27.5px, and may pass the plot's edges by 1px
    const one = [{ ...HOURLY[0], values: TOTALS.map((v, i) => i ? 0 : v * 1e6) }]
    const r = hourly({ labels: 'out', plotWidth: 50 }, one)
    expect([r.labels, r.unfit, r.annotations]).toEqual(['off', ['in', 'out'], undefined])
  })

  it('before the plot is measured, or with nothing to label, nothing is unfit', () => {
    const summary = (r: ReturnType<typeof seriesTraces>) => [r.labels, r.unfit]
    expect([
      summary(hourly({ labels: 'in' })),
      summary(hourly({ labels: 'in', plotWidth: 0 })),
      summary(hourly({ labels: 'in', plotWidth: 100 }, [{ ...HOURLY[0], values: TOTALS.map(() => 0) }])),
      summary(hourly({ labels: 'in', plotWidth: 100 }, [])),
    ]).toEqual([['in', []], ['in', []], ['in', []], ['in', []]])
  })
})
