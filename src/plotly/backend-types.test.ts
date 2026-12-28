/**
 * The helpers' outputs, typed without plotly.js, fit both backends' props: plotly's types (`<Plot>`) and the SVG
 * schema's (`<SvgBackend>`): `pnpm typecheck` checks the types, and the tests run each output through the SVG
 * backend's checks (the schema, and `config`), which also reject keys the types let through.
 */
import type { Config, Data, Layout as PlotlyLayout } from 'plotly.js'
import { describe, expect, it } from 'vitest'
import { autoMobileConfig, autoMobileLayout, mobileSafeConfig, mobileSafeLayout } from '../mobile/touch'
import { checkSvgProps, type SvgConfig } from '../react/SvgBackend'
import { mergePlotLayouts } from '../react/mergePlotLayouts'
import { validate, type Layout, type Trace } from '../svg/schema'
import { alignDualAxes } from './dual-axis'
import { createLayout } from './layout'
import { fittedXTicks, hourTicks, monthTicks, yearTicks } from './fit-ticks'
import { legendBelow } from './legend-below'
import { withMeans } from './means'
import { noteHoverTrace, noteLayers } from './notes'
import { repelLabels, repelToAnnotations } from './repel'
import { narrowYearTicks, responsiveMargins } from './responsive'
import { seriesTraces } from './series-traces'
import { barLabels } from './bar-labels'
import { LIGHT_THEME, themedLayout } from './theme'
import { buildTraces } from './traces'

type PL = Partial<PlotlyLayout>

/** Compile-time: `v` is assignable to both types. */
const both = <P, S>(v: P & S) => v

/** What the SVG backend's schema rejects in a figure. */
function unsupported(data: readonly Trace[], layout: Layout): string[] {
  const out: string[] = []
  validate(data, layout, (attr, detail) => { out.push(detail ? `${attr}: ${detail}` : attr) })
  return out
}

const repelOpts = { plotWidth: 400, plotHeight: 200, xRange: [0, 10] as [number, number], yRange: [0, 10] as [number, number], margin: { t: 10, r: 10, b: 30, l: 40 } }
const points = [{ x: 1, y: 2, markerSize: 6, text: 'a' }, { x: 2, y: 3, markerSize: 6, text: 'b' }]

describe('helper outputs fit both backends', () => {
  it('layouts', () => {
    const themed = themedLayout(LIGHT_THEME)
    both<PL, Layout>(themed)
    both<PL, Layout>(mobileSafeLayout())
    both<PL, Layout>(autoMobileLayout(true))
    both<Partial<Config>, SvgConfig>(mobileSafeConfig())
    both<Partial<Config>, SvgConfig>(autoMobileConfig(true))
    // generic: each backend's own layout type, in and out
    const plotly: PL = mergePlotLayouts(themed as PL, { title: { text: 't' } } as PL)
    const svg: Layout = mergePlotLayouts(themed as Layout, { title: 't' } as Layout)
    expect([plotly.title, svg.title]).toEqual([{ text: 't' }, 't'])
    expect(unsupported([], mergePlotLayouts<Layout>(themed, mobileSafeLayout()))).toEqual([])
    expect(() => checkSvgProps({ config: mobileSafeConfig() })).not.toThrow()
    // log axes are plotly-only
    const created: PL = createLayout({ title: 't', yAxisType: 'log', yAxis2Title: 'y2' })
    expect(created.hovermode).toBe('x unified')
  })

  it('legend, margins, ticks', () => {
    const { legend } = legendBelow({ names: ['a', 'b'], plotWidth: 300, plotHeight: 200 })
    both<PL['legend'], Layout['legend']>(legend)
    both<PL['margin'], Layout['margin']>(responsiveMargins(300, { t: 10, r: 10, b: 40, l: 50 }, { l: 30 }))
    both<PL['xaxis'], Layout['xaxis']>(narrowYearTicks([2020, 2021]))
    both<PL['xaxis'], Layout['xaxis']>(yearTicks(2000, 2020, 300))
    both<PL['xaxis'], Layout['xaxis']>(monthTicks(Date.UTC(2024, 0), Date.UTC(2025, 0), 300))
    const hours = hourTicks(300)
    both<PL['xaxis'], Layout['xaxis']>({ tickvals: hours.idxs, ticktext: hours.text })
    const fitted = fittedXTicks([{ type: 'bar', x: [2000, 2010, 2020] }], undefined, 300)
    both<PL['xaxis'], Layout['xaxis']>(fitted!)
    const aligned = alignDualAxes({ range1: [0, 10], range2: [0, 1] })!
    both<PL['yaxis'], Layout['yaxis']>(aligned.yaxis)
    both<PL['yaxis2'], Layout['yaxis2']>(aligned.yaxis2)
    const layout: Layout = {
      legend,
      margin: responsiveMargins(300, { t: 10, r: 10, b: 40, l: 50 }),
      xaxis: { ...narrowYearTicks([2020, 2021]), ...fitted },
      yaxis: aligned.yaxis,
      yaxis2: { ...aligned.yaxis2, overlaying: 'y' },
    }
    expect(unsupported([{ type: 'scatter', x: [2020], y: [1] }, { type: 'scatter', x: [2020], y: [1], yaxis: 'y2' }], layout)).toEqual([])
  })

  it('annotations', () => {
    const { annotations } = repelLabels(points, repelOpts)
    both<PL['annotations'], Layout['annotations']>(annotations)
    both<PL['annotations'], Layout['annotations']>(repelLabels(points, { ...repelOpts, connectors: { color: '#888', width: 1 } }).annotations)
    both<PL['annotations'], Layout['annotations']>(repelToAnnotations(points, {}, repelOpts))
    const connected = repelLabels(points, { ...repelOpts, connectors: { color: '#888', width: 1 } }).annotations
    expect(unsupported([], { annotations: [...annotations, ...connected] })).toEqual([])
  })

  it('notes', () => {
    const notes = [
      { id: 'w', title: 'W', severity: 'warning' as const, x0: '2013-02', x1: '2014-06' },
      { id: 'p', title: 'P', x: '2015-03-16', marker: { xshift: 4 } },
    ]
    for (const marker of ['glyph', 'number'] as const) {
      const { shapes, annotations } = noteLayers(notes, { period: 'month', marker })
      both<PL['shapes'], Layout['shapes']>(shapes)
      both<PL['annotations'], Layout['annotations']>(annotations)
      expect(unsupported([], { shapes, annotations })).toEqual([])
    }
    const trace = noteHoverTrace(notes, ['2013-01', '2013-02'])!
    both<Data[], Trace[]>([trace])
    expect(unsupported([trace], { hovermode: 'x unified' })).toEqual([])
  })

  it('traces', () => {
    const st = seriesTraces([2020, 2021], [{ name: 'a', color: '#f00', values: [1, 2] }, { name: 'b', color: '#00f', values: [3, null] }], {
      mode: 'stack', value: 'n', labels: 'out', plotWidth: 300, plotHeight: 200,
    })
    both<Data[], Trace[]>(st.traces)
    both<PL['yaxis'], Layout['yaxis']>(st.yaxis)
    both<PL['annotations'], Layout['annotations']>(st.annotations ?? [])
    expect(st.annotations?.length).toBe(2)
    expect(unsupported(st.traces, { barmode: st.barmode, yaxis: st.yaxis, annotations: st.annotations })).toEqual([])
    const inside = seriesTraces([2020, 2021], [{ name: 'a', color: '#f00', values: [1, 2] }], { mode: 'group', value: 'pct', labels: 'in', plotWidth: 300, plotHeight: 200 })
    expect(unsupported(inside.traces, { uniformtext: inside.uniformtext })).toEqual([])
    const lines = seriesTraces([2020, 2021], [{ name: 'a', color: '#f00', values: [1, 2] }], { mode: 'lines', value: 'n' })
    both<Data[], Trace[]>(lines.traces)
    expect(unsupported(lines.traces, {})).toEqual([])
    // stddev bands (`fill`) are plotly-only
    const stats = (mean: number) => ({ v: { mean, stddev: 1, min: mean - 1, max: mean + 1, count: 2 } })
    const data = [{ x: 1, xEnd: 2, metrics: stats(2) }, { x: 2, xEnd: 3, metrics: stats(3) }]
    const built: Data[] = buildTraces({ data, traces: [{ metric: 'v', name: 'a', color: '#f00', showStddev: true }] })
    expect([st.traces.length, lines.traces.length, built.length > 0]).toEqual([2, 1, true])
  })

  it('means', () => {
    const years = seriesTraces(['Jan', 'Feb'], [{ name: "'22", color: '#f00', values: [1, 2] }, { name: "'23", color: '#00f', values: [3, null] }], { mode: 'group', value: 'n' })
    for (const plot of ['group', 'lines'] as const) {
      for (const mode of ['all', '2', 'off'] as const) {
        const means = withMeans(years.traces, { mode, plot, prior: [[1, 1]] })
        both<Data[], Trace[]>(means.data)
        // `groupmeans` is the SVG backend's; plotly ignores it
        const plotly: PL = { barmode: years.barmode, ...means.layout }
        expect(unsupported(means.data, { barmode: years.barmode, ...means.layout })).toEqual([])
        expect(plotly.barmode).toEqual('group')
      }
    }
  })

  it('bar labels', () => {
    const series = [{ name: 'a', values: [1, 2] }, { name: 'b', values: [3, null] }]
    for (const coverage of ['none', 'highs', 'all'] as const) {
      const labels = barLabels(series, coverage, { minSize: 7 })
      const traces = series.map((s, k) => ({ type: 'bar' as const, name: s.name, x: [2020, 2021], y: [...s.values], ...labels.traces[k] }))
      both<Data[], Trace[]>(traces)
      // (`layout`'s keys are the SVG backend's; plotly ignores them)
      expect(unsupported(traces, { barmode: 'group', margin: { t: labels.room }, ...labels.layout })).toEqual([])
    }
  })
})
