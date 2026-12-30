import { describe, it, expect } from 'vitest'
import { heatmap, histogram, images, scaleanchor, scattergl } from './modules'
import { layoutScene } from './scene'
import { cellBox, hoverCross, hoverCrossAt, hoverPoints, middleCell, pointCrossAt, stepCell, type CellBox, type CellStep, type HoverModel, type HoverResult } from './hover'
import { hoverLabels } from './hoverLabels'
import { plainText, templateString } from './text'
import type { MeasureText } from './legend'
import type { HoverCrossStyle, Layout, Trace } from './schema'
import { CROSS_BRIGHTEN, CROSS_FADE, CROSS_OUTLINE, CROSS_WIDEN, crossStyle } from './cross'
import { fittedXTicks } from '../plotly/fit-ticks'

const { round } = Math

// plot area: x 50..450 (400px), y 50..250 (200px)
const LAYOUT: Layout = { width: 500, height: 300, margin: { l: 50, r: 50, t: 50, b: 50 }, showlegend: false }
/** Deterministic text measurement: 6px per char, ascent 10, descent 3. */
const measure: MeasureText = (text, font) => ({ width: text.length * 6, height: font.size, ascent: 10, descent: 3 })
/** Every module (`pltly/svg/modules`): what these figures draw. */
const modules = [heatmap, histogram, images, scaleanchor, scattergl]
const model = (data: Trace[], layout: Layout = {}): HoverModel =>
  layoutScene(data, { ...LAYOUT, ...layout }, { width: 500, height: 300, measureText: measure, modules }).hover

const x = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
const lines: Trace[] = [
  { name: 'A', mode: 'lines', x, y: x.map(v => v) },
  { name: 'B', mode: 'lines', x, y: x.map(v => 10 - v) },
]

/** (trace, index) pairs, plotly's `hoverData` order. */
const hovered = (r: HoverResult | null) => r?.points.map(p => [p.trace.index, p.index]) ?? null

describe('hoverPoints', () => {
  it('returns null off the plot area or with hovermode false', () => {
    const m = model(lines, { hovermode: 'x unified' })
    expect(hoverPoints(m, { x: 49, y: 100 })).toBe(null)
    expect(hoverPoints(m, { x: 451, y: 100 })).toBe(null)
    expect(hoverPoints(model(lines, { hovermode: false }), { x: 250, y: 100 })).toBe(null)
  })

  it("'x unified': every trace at the winner's x, closest first", () => {
    const m = model(lines, { hovermode: 'x unified' })
    // x = 3 is at 50 + 3·(400/10) = 170px. A wins the first pass (y is irrelevant; equal distances
    // keep trace order), then the compare pass re-finds B at x = 3 exactly (distance 0), which sorts
    // ahead of A's first-pass distance (1px, kinked)
    expect(hovered(hoverPoints(m, { x: 171, y: 110 }))).toEqual([[1, 3], [0, 3]])
    // midway between points: 20px raw, 17.67 kinked (`rad` 3): within the default `hoverdistance`
    // (20), beyond 15
    expect(hovered(hoverPoints(m, { x: 150, y: 110 }))).toEqual([[1, 3], [0, 3]])
    expect(hovered(hoverPoints(model(lines, { hovermode: 'x unified', hoverdistance: 15 }), { x: 150, y: 110 }))).toEqual([])
    const r = hoverPoints(m, { x: 171, y: 110 })!
    expect(r.points.map(p => [p.xLabel, p.yLabel, p.xVal, p.yVal])).toEqual([['3', '7', 3, 7], ['3', '3', 3, 3]])
  })

  it("'closest': one point, the nearest in 2D", () => {
    const m = model(lines, { hovermode: 'closest' })
    expect(hovered(hoverPoints(m, { x: 171, y: 112 }))).toEqual([[1, 3]])
    expect(hovered(hoverPoints(m, { x: 171, y: 188 }))).toEqual([[0, 3]])
  })

  it("log axes: events report the data as given (not 10^log10), and the pointer's `xval` / `yval` as data (`p2c`)", () => {
    // (0.4347618831238882's log10, raised back, is 0.43476188312388825)
    const y = [0.9936309330796707, 0.4347618831238882, 0.2454124603739592, 3]
    // x: 1e0..1e4 over 400px (100px a decade); y: 1e-1..1e1 over 200px
    const m = model([{ name: 'A', mode: 'markers', x: [1, 10, 100, 1000], y }], { hovermode: 'x', xaxis: { type: 'log', range: [0, 4] }, yaxis: { type: 'log', range: [-1, 1] } })
    const r = hoverPoints(m, { x: 250, y: 150 })!
    expect(r.points.map(p => [p.index, p.xVal, p.yVal])).toEqual([[2, 100, 0.2454124603739592]])
    expect([r.xval, r.yval]).toEqual([100, 1])
    expect(hoverPoints(m, { x: 150, y: 150 })!.points.map(p => [p.index, p.xVal, p.yVal])).toEqual([[1, 10, 0.4347618831238882]])
  })

  it('a log axis without `x`: the point indices, of which 0 is invalid (plotly `x0: 0`, `dx: 1`, in data units)', () => {
    // x: 1e0..1e1 over 400px; 2 is at 50 + 400·log10(2) = 170.4px
    const m = model([{ name: 'A', mode: 'markers', y: [5, 6, 7] }], { hovermode: 'x', xaxis: { type: 'log', range: [0, 1] } })
    expect(hoverPoints(m, { x: 170, y: 150 })!.points.map(p => [p.index, p.xVal, p.yVal])).toEqual([[2, 2, 7]])
    expect(hoverPoints(m, { x: 50, y: 150 })!.points.map(p => [p.index, p.xVal, p.yVal])).toEqual([[1, 1, 6]])
  })

  it('ties go to the last index (plotly `getClosest` scans with `<=`)', () => {
    const m = model([{ name: 'D', mode: 'lines', x: [0, 1, 1, 1, 2], y: [0, 1, 2, 3, 4] }], { hovermode: 'x' })
    // x = 1 → 250px (range 0..2 → 200px/unit)
    expect(hovered(hoverPoints(m, { x: 250, y: 100 }))).toEqual([[0, 3]])
  })

  it("skips `hoverinfo: 'skip'` traces and filters labels by `hoverinfo` flags", () => {
    const m = model([{ ...lines[0], hoverinfo: 'skip' }, { ...lines[1], hoverinfo: 'y+name' }], { hovermode: 'x unified' })
    const r = hoverPoints(m, { x: 170, y: 100 })!
    expect(r.points.map(p => [p.trace.index, p.xLabel, p.yLabel, p.name])).toEqual([[1, undefined, '7', 'B']])
  })

  it('a lone trace hovers without its name by default (`coerceHoverinfo`)', () => {
    const r = hoverPoints(model([lines[0]], { hovermode: 'x unified' }), { x: 170, y: 100 })!
    expect(r.points.map(p => [p.hoverinfo, p.name])).toEqual([['x+y+z+text', undefined]])
  })

  it("grouped bars in 'x' mode: the whole group's extent, bars after points", () => {
    const bars: Trace[] = [
      { type: 'bar', name: 'P', x: [1, 2, 3], y: [3, 1, 2] },
      { type: 'bar', name: 'Q', x: [1, 2, 3], y: [2, 2, 2] },
      { name: 'L', mode: 'lines', x: [1, 2, 3], y: [1, 1, 1] },
    ]
    const m = model(bars, { hovermode: 'x' })
    const r = hoverPoints(m, { x: 250, y: 150 })!
    // L wins; the compare pass adds the bars (negative in-box pseudo-distances) last-trace-first
    expect(hovered(r)).toEqual([[2, 1], [1, 1], [0, 1]])
    // x range [0.5, 3.5] → 400/3 px per unit; group [1.6, 2.4] (gap 0.2) → 146.67..253.33
    expect(r.points.slice(1).map(p => [p.x0, p.x1])).toEqual([[146.67, 253.33], [146.67, 253.33]])
  })

  it("a `base` bar's value is where it ends, as in plotly", () => {
    const r = hoverPoints(model([{ type: 'bar', name: 'B', x: [1], y: [2], base: 3 }], { hovermode: 'x', xaxis: { range: [0, 2] }, yaxis: { range: [0, 10] } }), { x: 250, y: 150 })!
    expect(r.points.map(p => [p.xLabelVal, p.yLabelVal, p.y0])).toEqual([[1, 5, 100]])
  })

  it('binary search on sorted x matches the linear scan (random data, duplicates, gaps)', () => {
    let seed = 7
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const n = 300
    let xv = 0
    const xs = Array.from({ length: n }, () => (xv += rand() < 0.2 ? 0 : round(rand() * 30) / 10))
    const ys = xs.map((_, i) => rand() < 0.05 ? null : round(rand() * 100) / 10 + i % 3)
    for (const hovermode of ['x', 'x unified', 'closest'] as const) {
      for (const mode of ['lines', 'markers'] as const) {
        const m = model([{ name: 'R', mode, x: xs, y: ys, marker: { size: 8 } }, lines[0]], { hovermode, hoverdistance: -1 })
        expect(m.traces[0].kind === 'scatter' && m.traces[0].sortedX).toBe(true)
        const linear: HoverModel = { ...m, traces: m.traces.map(t => t.kind === 'scatter' ? { ...t, sortedX: false } : t) }
        for (let k = 0; k < 200; k++) {
          const p = { x: 50 + rand() * 400, y: 50 + rand() * 200 }
          expect(hovered(hoverPoints(m, p))).toEqual(hovered(hoverPoints(linear, p)))
        }
      }
    }
  })

  it('100k-point sorted trace: fast hit-testing', () => {
    const n = 100_000
    const xs = Array.from({ length: n }, (_, i) => i)
    const ys = xs.map(i => Math.sin(i / 1000))
    const m = model([{ name: 'big', mode: 'lines', x: xs, y: ys }], { hovermode: 'x unified' })
    const moves = 2000
    const t0 = performance.now()
    for (let k = 0; k < moves; k++) hoverPoints(m, { x: 50 + (k * 0.2) % 400, y: 150 })
    const sorted = performance.now() - t0
    const linear: HoverModel = { ...m, traces: m.traces.map(t => t.kind === 'scatter' ? { ...t, sortedX: false } : t) }
    const t1 = performance.now()
    for (let k = 0; k < 20; k++) hoverPoints(linear, { x: 50 + k, y: 150 })
    const scan = (performance.now() - t1) / 20
    console.log(`100k points: ${(sorted / moves * 1000).toFixed(1)}µs per hover (binary search) vs ${(scan * 1000).toFixed(0)}µs (plotly-style scan)`)
    // generous: ≥ 100× headroom over a 60 Hz frame
    expect(sorted / moves).toBeLessThan(0.15)
  })
})

describe('scattergl (plotly WebGL hover)', () => {
  // x 0..10 over 400px (40px a unit), y 0..10 over 200px (20px a unit)
  const sq: Layout = { xaxis: { range: [0, 10] }, yaxis: { range: [0, 10] } }
  const pts = (type: 'scatter' | 'scattergl', extra: Partial<Trace> = {}) => [{ type, mode: 'markers', x: [1, 2, 2, 3], y: [1, 4, 6, 8], ...extra } as Trace]

  it("'x': a tie goes to the first point (a scatter's to the last)", () => {
    const at = (type: 'scatter' | 'scattergl') => hovered(hoverPoints(model(pts(type), { ...sq, hovermode: 'x' }), { x: 130, y: 100 }))
    expect([at('scattergl'), at('scatter')]).toEqual([[[0, 1]], [[0, 2]]])
  })

  it("'closest': the distance to the center, not the marker's edge; labels 1px either side of it", () => {
    // (2, 4) is at (130, 170): the pointer 25px right of it, past the default `hoverdistance` (20) but 15px from
    // a size-20 marker's edge
    const at = (type: 'scatter' | 'scattergl') => hoverPoints(model(pts(type, { marker: { size: 20 } }), { ...sq, hovermode: 'closest' }), { x: 155, y: 170 })
    expect([hovered(at('scattergl')), hovered(at('scatter'))]).toEqual([[], [[0, 1]]])
    const near = hoverPoints(model(pts('scattergl', { marker: { size: 20 } }), { ...sq, hovermode: 'closest' }), { x: 140, y: 170 })!
    expect(near.points.map(p => [p.trace.index, p.index, p.x0, p.x1, p.y0, p.y1])).toEqual([[0, 1, 79, 81, 119, 121]])
  })

  it("from 1e5 points (plotly's tree), 'x' only finds points in the y range shown", () => {
    // x 0..1e5 over 400px (250 a px): only point 50000 is in the y range; 50099–50101 round to the pointer's 250.4px,
    // and the first of them wins
    const hoverAt = (n: number) => hovered(hoverPoints(model([{
      type: 'scattergl', mode: 'markers', x: Array.from({ length: n }, (_, i) => i), y: Array.from({ length: n }, (_, i) => i === 50_000 ? 5 : 50),
    }], { xaxis: { range: [0, 1e5] }, yaxis: { range: [0, 10] }, hovermode: 'x' }), { x: 250.4, y: 150 }))
    expect([hoverAt(100_000), hoverAt(99_999)]).toEqual([[[0, 50_000]], [[0, 50_099]]])
  })
})

describe('stacked panels (`yaxis2` without `overlaying`)', () => {
  // `y` below over [0, 0.5] (y 150–250), `y2` above over [0.75, 1] (y 50–100): a gap at y 100–150. A at x = 3
  // (170px) is y 3 → 220px; B, y 7 → 65px.
  const panels: Layout = { hovermode: 'x unified', xaxis: { range: [0, 10] }, yaxis: { domain: [0, 0.5], range: [0, 10] }, yaxis2: { domain: [0.75, 1], range: [0, 10] } }
  const data: Trace[] = [lines[0], { ...lines[1], yaxis: 'y2' }]
  const m = (layout: Layout = {}) => model(data, { ...panels, ...layout })
  const at = (y: number, layout: Layout = {}) => hovered(hoverPoints(m(layout), { x: 170, y }))

  it('searches the panel under the pointer; nothing in the gap', () => {
    expect([at(200), at(75), at(125)]).toEqual([[[0, 3]], [[1, 3]], null])
  })

  it("`hoversubplots: 'axis'`: every panel along `x`, in `x` modes", () => {
    const axis: Layout = { hoversubplots: 'axis' }
    // the hovered panel's points first (plotly `sortHoverData`)
    expect([at(75, axis), at(200, axis), at(66, { ...axis, hovermode: 'closest' })]).toEqual([[[1, 3], [0, 3]], [[0, 3], [1, 3]], [[1, 3]]])
  })

  it("draws each point's label at its own panel, and `'across'` spikes over both panels", () => {
    const xMode = m({ hovermode: 'x', hoversubplots: 'axis', xaxis: { range: [0, 10], showspikes: true, spikemode: 'across' } })
    const s = hoverLabels(hoverPoints(xMode, { x: 170, y: 75 })!, xMode, measure)
    expect(s.labels.map(l => [l.trace, l.y])).toEqual([[1, 65], [0, 220]])
    expect(s.spikes.flatMap(sp => sp.kind === 'line' ? [[sp.x1, sp.y1, sp.x2, sp.y2]] : [])).toEqual([[170, 50, 170, 250], [170, 50, 170, 250]])
  })

  it("`'axis'`: spikes only for the hovered panel's points (plotly `selectClosestPoint`)", () => {
    // hbt's band: the top panel's line skips hover, so hovering there lists B (below), without a spike
    const m2 = model([{ ...lines[0], yaxis: 'y2', hoverinfo: 'skip' }, lines[1]], { ...panels, hoversubplots: 'axis' })
    const spikes = (y: number) => {
      const r = hoverPoints(m2, { x: 170, y })!
      return [hovered(r), hoverLabels(r, m2, measure).spikes.length]
    }
    expect([spikes(75), spikes(200)]).toEqual([[[[1, 3]], 0], [[[1, 3]], 2]])
  })
})

describe('hover labels', () => {
  it('unified box: title, "name : value" rows in legend order', () => {
    const m = model(lines, { hovermode: 'x unified' })
    const s = hoverLabels(hoverPoints(m, { x: 171, y: 110 })!, m, measure)
    expect(s.unified?.title?.lines).toEqual(['3'])
    expect(s.unified?.items.map(i => [i.trace, i.text.lines])).toEqual([[0, ['A : 3']], [1, ['B : 7']]])
    expect(s.labels).toEqual([])
    // unified hover draws an 'across' dotted x spike by default: background, then foreground
    expect(s.spikes.map(sp => sp.kind === 'line' ? [sp.x1, sp.y1, sp.x2, sp.y2, sp.width, sp.dasharray] : null)).toEqual([
      [170, 50, 170, 250, 3.5, null],
      [170, 50, 170, 250, 1.5, '3px,3px'],
    ])
  })

  it("`xaxis.unifiedhovertitle`: the box's title, a template over the raw x (plotly ≥3.1)", () => {
    // year ticks label 2014 "'14"; the title still shows the full year
    const years: Trace[] = [{ type: 'bar', name: 'A', x: [2013, 2014, 2015], y: [1, 2, 3] }]
    const titles = (xaxis: Layout['xaxis'], data = years, at = 250) => {
      const m = model(data, { hovermode: 'x unified', xaxis })
      return hoverLabels(hoverPoints(m, { x: at, y: 200 })!, m, measure).unified?.title?.lines
    }
    const ticks: Layout['xaxis'] = { tickmode: 'array', tickvals: [2013, 2014, 2015], ticktext: ["'13", "'14", "'15"] }
    expect(titles(ticks)).toEqual(["'14"])
    expect(titles({ ...ticks, unifiedhovertitle: { text: '%{x}' } })).toEqual(['2014'])
    expect(titles({ ...ticks, unifiedhovertitle: { text: 'Year %{x}<br>(fiscal)' } })).toEqual(['Year 2014', '(fiscal)'])
    // dates: `%{x}` is the date string, formatted with `|`
    const months: Trace[] = [{ type: 'bar', name: 'A', x: ['2024-01-01', '2024-02-01', '2024-03-01'], y: [1, 2, 3] }]
    expect(titles({ unifiedhovertitle: { text: '%{x|%b %Y}' } }, months)).toEqual(['Feb 2024'])
    expect(titles({ unifiedhovertitle: { text: '%{x}' } }, months)).toEqual(['2024-02-01'])
  })

  it("`hoverplacement: 'title'` (pltly's): a trace's hover text joins the box's title line, and gets no row", () => {
    // crashes' deaths by victim type, stacked, with the year's total in an invisible scatter
    const total = (placement?: 'title'): Trace => ({
      type: 'scatter', mode: 'markers', name: 'Total', showlegend: false, x: [2016, 2017], y: [24, 26], marker: { size: 0 },
      hovertemplate: '%{y:,.0f} total<extra></extra>', ...placement && { hoverplacement: placement },
    })
    const types: Trace[] = [
      { type: 'bar', name: 'Drivers', x: [2016, 2017], y: [10, 9] },
      { type: 'bar', name: 'Pedestrians', x: [2016, 2017], y: [14, 17] },
    ]
    const ticks: Layout['xaxis'] = { tickmode: 'array', tickvals: [2016, 2017], ticktext: ["'16", "'17"] }
    const box = (data: Trace[], xaxis: Layout['xaxis'] = ticks) => {
      const m = model(data, { hovermode: 'x unified', barmode: 'stack', xaxis })
      const u = hoverLabels(hoverPoints(m, { x: 350, y: 200 })!, m, measure).unified
      return { title: u?.title?.lines, rows: u?.items.map(i => [i.trace, i.text.lines]) }
    }
    // stacked bars: the legend's order is reversed, top segment first
    const rows = [[1, ['Pedestrians : 17']], [0, ['Drivers : 9']]]
    expect(box([...types, total('title')])).toEqual({ title: ["'17 · 26 total"], rows })
    // after a `unifiedhovertitle` template's text
    expect(box([...types, total('title')], { ...ticks, unifiedhovertitle: { text: '%{x}' } })).toEqual({ title: ['2017 · 26 total'], rows })
    // without it, the trace has a row, as in plotly
    expect(box([...types, total()])).toEqual({ title: ["'17"], rows: [[2, ['26 total']], ...rows] })
    // outside unified boxes, a label as any trace's
    const m = model([...types, total('title')], { hovermode: 'x', barmode: 'stack', xaxis: ticks })
    expect(hoverLabels(hoverPoints(m, { x: 350, y: 200 })!, m, measure).labels.map(l => l.trace).sort()).toEqual([0, 1, 2])
  })

  it("`fittedXTicks`' nudged ticks keep hover labels the full value, where exact ones would be the tick's text", () => {
    const months = Array.from({ length: 24 }, (_, i) => `${2024 + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, '0')}-01`)
    const data: Trace[] = [{ type: 'bar', name: 'A', x: months, y: months.map((_, i) => 1 + i % 5) }]
    const fitted = fittedXTicks(data, undefined, 400)!
    expect(fitted.ticktext).toEqual(["Jan '24", 'Apr', 'Jul', 'Oct', "Jan '25", 'Apr', 'Jul', 'Oct'])
    // hover July 2024 (the 7th of 24 bars, across the 400px plot area), in each hover mode
    const labels = (xaxis: Layout['xaxis']) => (['x unified', 'x'] as const).map(hovermode => {
      const m = model(data, { hovermode, xaxis })
      const s = hoverLabels(hoverPoints(m, { x: 50 + 400 * 6.5 / 24, y: 240 })!, m, measure)
      return hovermode === 'x' ? s.common?.text.lines : s.unified?.title?.lines
    })
    expect(labels(fitted)).toEqual([['Jul 2024'], ['Jul 2024']])
    const exact = { ...fitted, tickvals: fitted.tickvals.map(v => String(v).slice(0, 10)) }
    expect(labels(exact)).toEqual([['Jul'], ['Jul']])
  })

  it("`unifiedHoverY` sets the 'x unified' box's top only", () => {
    const tops = (hovermode: 'x unified' | 'y unified') => {
      const m = model(lines, { hovermode })
      const r = hoverPoints(m, { x: 171, y: 110 })!
      const [free, pinned] = [{}, { unifiedHoverY: 24 }].map(opts => hoverLabels(r, m, measure, opts).unified!)
      return { pinned: pinned.y, rest: JSON.stringify({ ...pinned, y: free.y }) === JSON.stringify(free), moved: pinned.y !== free.y }
    }
    expect(tops('x unified')).toEqual({ pinned: 24, rest: true, moved: true })
    expect(tops('y unified').moved).toBe(false)
  })

  it("'x' mode: per-trace labels plus the common x label", () => {
    const m = model(lines, { hovermode: 'x' })
    const s = hoverLabels(hoverPoints(m, { x: 171, y: 110 })!, m, measure)
    expect(s.common?.text.lines).toEqual(['3'])
    expect(s.labels.map(l => [l.trace, l.nums.lines, l.name?.lines])).toEqual([[1, ['7'], ['B']], [0, ['3'], ['A']]])
  })

  it('hovertemplate: d3 formats, customdata, fullData, <extra>, fallback', () => {
    const data = { y: 12500.4, x: '2024-03-05', customdata: ['st5', 0.25], fullData: { name: 'Rides' } }
    const labels = { yLabel: '12.5k' }
    expect(templateString('%{y:,.0f} (%{y}) %{customdata[0]} %{customdata[1]:.1%} %{fullData.name} %{x|%b %-d} %{nope}', data, labels))
      .toEqual('12,500 (12.5k) st5 25.0% Rides Mar 5 -')
    const m = model([{ ...lines[0], hovertemplate: '%{y:.1f}<extra>%{fullData.name}</extra>' }, lines[1]], { hovermode: 'x' })
    const s = hoverLabels(hoverPoints(m, { x: 171, y: 110 })!, m, measure)
    expect(s.labels.map(l => [l.nums.lines, l.name?.lines])).toEqual([[['7'], ['B']], [['3.0'], ['A']]])
  })

  it('hovertemplate per point (plotly `arrayOk`): each point its own; one past the end, the default text', () => {
    const m = model([{ ...lines[0], hovertemplate: x.slice(0, 4).map(i => `%{y} #${i}<extra></extra>`) }, lines[1]], { hovermode: 'x' })
    const at = (px: number) => hoverLabels(hoverPoints(m, { x: px, y: 110 })!, m, measure).labels.map(l => [l.nums.lines, l.name?.lines])
    expect(at(171)).toEqual([[['7'], ['B']], [['3 #3'], undefined]])
    expect(at(211)).toEqual([[['6'], ['B']], [['4'], ['A']]])
  })

  it('names truncate at `namelength` (plotly `plainText`)', () => {
    expect(plainText('A very long trace name', 15)).toEqual('A very long ...')
    expect(plainText('Short', 15)).toEqual('Short')
    expect(plainText('No limit at all here', -1)).toEqual('No limit at all here')
  })
})

describe('heatmap cells: `cellBox`, `stepCell`, `middleCell`', () => {
  // 3 rows × 5 columns: x -0.5..4.5 over 400px (80 a column), y -0.5..2.5 over 200px, row 0 at the bottom (no colorbar)
  const z = [[1, 2, 3, 4, 5], [6, 7, 8, 9, 10], [11, 12, 13, 14, 15]]
  const grid = (layout: Layout = {}, own: Partial<Trace> = {}) => model([{ type: 'heatmap', z, showscale: false, ...own } as Trace], layout)
  const r2 = (b: CellBox | null) => b && { x: round(b.x * 100) / 100, y: round(b.y * 100) / 100, width: round(b.width * 100) / 100, height: round(b.height * 100) / 100 }
  const box = (m: HoverModel, cell: [number, number]) => r2(cellBox(m, { trace: 0, cell }))
  const step = (m: HoverModel, cell: [number, number], s: CellStep) => stepCell(m, { trace: 0, cell }, s)?.cell ?? null
  const STEPS = ['left', 'right', 'up', 'down'] as const

  it("a cell's box on the figure, clipped to its panel; none out of view, or past the trace's cells", () => {
    expect([box(grid(), [0, 0]), box(grid(), [2, 4]), box(grid(), [3, 0]), box(grid(), [0, 5])]).toEqual([
      { x: 50, y: 183.33, width: 80, height: 66.67 },
      { x: 370, y: 50, width: 80, height: 66.67 },
      null,
      null,
    ])
    // x 1..3: column 0 out of view, 1 and 3 halved
    const zoomed = grid({ xaxis: { range: [1, 3] } })
    expect([box(zoomed, [0, 0]), box(zoomed, [0, 1]), box(zoomed, [0, 3])]).toEqual([
      null,
      { x: 50, y: 183.33, width: 100, height: 66.67 },
      { x: 350, y: 183.33, width: 100, height: 66.67 },
    ])
    // (`zsmooth`: no cells)
    expect(box(grid({}, { zsmooth: 'fast' }), [0, 0])).toBe(null)
  })

  it('arrows step on screen: right along x, up along y (down when y is reversed); none past the edge', () => {
    expect(STEPS.map(s => step(grid(), [1, 2], s))).toEqual([[1, 1], [1, 3], [2, 2], [0, 2]])
    expect(STEPS.map(s => step(grid({ yaxis: { range: [2.5, -0.5] } }), [1, 2], s))).toEqual([[1, 1], [1, 3], [0, 2], [2, 2]])
    expect(STEPS.map(s => step(grid({ xaxis: { range: [4.5, -0.5] } }), [1, 2], s))).toEqual([[1, 3], [1, 1], [2, 2], [0, 2]])
    expect([step(grid(), [1, 4], 'right'), step(grid(), [1, 0], 'left'), step(grid(), [2, 2], 'up'), step(grid(), [0, 2], 'down')]).toEqual([null, null, null, null])
  })

  it('steps skip gaps without `hoverongaps`, and stop at the edge of the view', () => {
    const gaps = z.map((row, i) => row.map((v, j) => i === 1 && (j === 3 || j === 4) ? null : v))
    expect([
      step(grid({}, { z: gaps, hoverongaps: false }), [1, 2], 'right'),
      step(grid({}, { z: gaps, hoverongaps: false }), [0, 3], 'up'),
      step(grid({}, { z: gaps }), [1, 2], 'right'),
      step(grid({ xaxis: { range: [0.5, 2.5] } }), [1, 2], 'right'),
      step(grid({ xaxis: { range: [0.5, 2.5] } }), [1, 2], 'left'),
    ]).toEqual([null, [2, 3], [1, 3], null, [1, 1]])
  })

  it("the keyboard's start: the middle cell, else the next one that hovers", () => {
    const gap = z.map((row, i) => row.map((v, j) => i === 1 && j === 2 ? null : v))
    expect([
      middleCell(grid())?.cell,
      middleCell(grid({}, { z: gap, hoverongaps: false }))?.cell,
      middleCell(model([{ name: 'A', mode: 'lines', x, y: x }])),
    ]).toEqual([[1, 2], [1, 3], null])
  })

  describe('`hovercross`: the veil over the cells but the hovered row and column, the bands they carry, the points there', () => {
    type Cross = 'row' | 'column' | 'row+column' | 'none'
    const cross = (m: HoverModel, at: { x: number, y: number }) => {
      const c = hoverCross(m, hoverCrossAt(hoverPoints(m, at)))
      return c && { veil: c.veil.map(r2), bands: c.bands.map(r2), points: c.points }
    }
    // cell [1, 2]'s center: column 2 is x 210..290, row 1 y 116.67..183.33
    const mid = { x: 250, y: 150 }
    const crossed = (hovercross: Cross, layout: Layout = {}) => cross(grid({ hovermode: 'closest', ...layout }, { hovercross } as Partial<Trace>), mid)

    it('row, column or both; none without `hovercross`', () => {
      expect(crossed('row+column')).toEqual({
        veil: [
          { x: 50, y: 50, width: 160, height: 66.67 },
          { x: 50, y: 183.33, width: 160, height: 66.67 },
          { x: 290, y: 50, width: 160, height: 66.67 },
          { x: 290, y: 183.33, width: 160, height: 66.67 },
        ],
        bands: [],
        points: [],
      })
      expect(crossed('column')).toEqual({ veil: [{ x: 50, y: 50, width: 160, height: 200 }, { x: 290, y: 50, width: 160, height: 200 }], bands: [], points: [] })
      expect(crossed('row')).toEqual({ veil: [{ x: 50, y: 50, width: 400, height: 66.67 }, { x: 50, y: 183.33, width: 400, height: 66.67 }], bands: [], points: [] })
      expect([crossed('none'), cross(grid({ hovermode: 'closest' }), mid)]).toEqual([null, null])
    })

    it('in view: the cells past the range are left out', () => {
      // (x 1..3, 200px a unit: columns 0 and 4 out of view, column 2 x 150..350)
      expect(crossed('column', { xaxis: { range: [1, 3] } })).toEqual({ veil: [{ x: 50, y: 50, width: 100, height: 200 }, { x: 350, y: 50, width: 100, height: 200 }], bands: [], points: [] })
    })

    // the heatmap over a line on y2: y 50..170 (3 rows, 40px: row 1 y 90..130), y2 190..250; column 2 x 210..290
    const strip = (hovercross: Cross) => model([
      { type: 'heatmap', z, showscale: false, hovercross } as Trace,
      { type: 'scatter', mode: 'lines', x: [0, 1, 2, 3, 4], y: [1, 2, 3, 2, 1], yaxis: 'y2' },
    ], { hovermode: 'closest', yaxis: { domain: [0.4, 1] }, yaxis2: { domain: [0, 0.3] } })
    const column2 = [{ x: 50, y: 50, width: 160, height: 120 }, { x: 290, y: 50, width: 160, height: 120 }]

    it("the column carries down the other panels on its x axis, as a band, and picks the line's point there", () => {
      expect(cross(strip('row+column'), { x: 250, y: 110 })).toEqual({
        veil: [
          { x: 50, y: 50, width: 160, height: 40 },
          { x: 50, y: 130, width: 160, height: 40 },
          { x: 290, y: 50, width: 160, height: 40 },
          { x: 290, y: 130, width: 160, height: 40 },
        ],
        bands: [{ x: 210, y: 190, width: 80, height: 60 }],
        points: [{ trace: 1, index: 2 }],
      })
    })

    it("a point there picks the heatmap's column at it (not its row: the line isn't on its y axis)", () => {
      const m = strip('row+column')
      const at = hoverPoints(m, { x: 252, y: 200 })
      expect(at?.points.map(p => [p.trace.index, p.index])).toEqual([[1, 2]])
      expect(cross(m, { x: 252, y: 200 })).toEqual({ veil: column2, bands: [{ x: 210, y: 190, width: 80, height: 60 }], points: [] })
      expect(cross(strip('row'), { x: 252, y: 200 })).toBe(null)
    })

    describe('styles (`HoverCrossStyle`), mixed', () => {
      const r1 = (v: number) => round(v * 100) / 100
      /** The cross at cell [1, 2] (column 2: x 210..290; row 1: y 116.67..183.33), every cell one gray */
      const styled = (hovercross: HoverCrossStyle, own: Partial<Trace> = {}) => {
        const m = grid({ hovermode: 'closest' }, { hovercross, colorscale: [[0, 'rgb(100,100,100)'], [1, 'rgb(100,100,100)']], ...own } as Partial<Trace>)
        const c = hoverCross(m, hoverCrossAt(hoverPoints(m, mid)))
        return c && {
          veil: c.veil.map(v => ({ ...r2(v), opacity: v.opacity })),
          // (by their edges)
          cells: c.cells.map(b => ({ x: [r1(b.x), r1(b.x + b.width)], y: [r1(b.y), r1(b.y + b.height)], color: b.color, part: b.part })),
          rails: c.rails.map(l => ({ x1: r1(l.x1), y1: r1(l.y1), x2: r1(l.x2), y2: r1(l.y2), width: l.width })),
        }
      }
      const gray = 'rgba(100,100,100,1)'

      it('resolved: a string fades (0.25); an object shows the row and column, faded, unless told; `true` strengths', () => {
        const color = (v: number) => `${v}`
        const off = { brighten: 0, widen: 0, outline: 0, gap: [0, 0], color }
        expect([
          crossStyle('column', color, [0, 0]),
          crossStyle({}, color, [0, 0]),
          crossStyle({ show: 'row', fade: false, brighten: true, widen: true, outline: true }, color, [1, 2]),
          crossStyle({ fade: 0.4, brighten: 0.1, widen: 6, outline: 2 }, color, [0, 0]),
          crossStyle('none', color, [0, 0]),
          crossStyle({ show: 'none', widen: 4 }, color, [0, 0]),
          crossStyle(undefined, color, [0, 0]),
        ]).toEqual([
          { row: false, column: true, fade: CROSS_FADE, ...off },
          { row: true, column: true, fade: CROSS_FADE, ...off },
          { row: true, column: false, fade: 0, brighten: CROSS_BRIGHTEN, widen: CROSS_WIDEN, outline: CROSS_OUTLINE, gap: [1, 2], color },
          { row: true, column: true, fade: 0.4, brighten: 0.1, widen: 6, outline: 2, gap: [0, 0], color },
          undefined, undefined, undefined,
        ])
        expect([CROSS_FADE, CROSS_BRIGHTEN, CROSS_WIDEN, CROSS_OUTLINE]).toEqual([0.25, 0.15, 4, 1])
      })

      it("`widen`: the column's cells drawn wider (each row's), the row's taller (each column's), over their neighbors; no veil with `fade: false`", () => {
        expect(styled({ show: 'column', fade: false, widen: 10 })).toEqual({
          veil: [],
          // (rows 0..2, bottom up)
          cells: [
            { x: [205, 295], y: [183.33, 250], color: gray, part: 'column' },
            { x: [205, 295], y: [116.67, 183.33], color: gray, part: 'column' },
            { x: [205, 295], y: [50, 116.67], color: gray, part: 'column' },
          ],
          rails: [],
        })
        expect(styled({ show: 'row', fade: false, widen: 10 })!.cells).toEqual([50, 130, 210, 290, 370].map(x => ({ x: [x, x + 80], y: [111.67, 188.33], color: gray, part: 'row' })))
        // (at the plot's edge: within it)
        // (3 columns, 133.33px each: column 1 x 183.33..316.67; at x 50, column 0 grows only rightward)
        const edge = grid({ hovermode: 'closest' }, { z: z.map(row => row.slice(2)), hovercross: { show: 'column', widen: 10 } } as Partial<Trace>)
        expect(hoverCross(edge, { cell: { trace: 0, cell: [0, 0] } })!.cells.map(b => [r1(b.x), r1(b.x + b.width)])).toEqual([[50, 188.33], [50, 188.33], [50, 188.33]])
      })

      it('`brighten`: the cells, in their place (inset by the gaps), lightened toward white; with the veil', () => {
        expect(styled({ show: 'column', brighten: 0.5 }, { xgap: 4, ygap: 2 } as Partial<Trace>)).toEqual({
          veil: [{ x: 50, y: 50, width: 160, height: 200, opacity: 0.25 }, { x: 290, y: 50, width: 160, height: 200, opacity: 0.25 }],
          // (100 halfway to 255: 177.5)
          cells: [
            { x: [212, 288], y: [184.33, 249], color: 'rgb(178, 178, 178)', part: 'column' },
            { x: [212, 288], y: [117.67, 182.33], color: 'rgb(178, 178, 178)', part: 'column' },
            { x: [212, 288], y: [51, 115.67], color: 'rgb(178, 178, 178)', part: 'column' },
          ],
          rails: [],
        })
      })

      it('`outline`: rails outside the column (row), as wide as given, along the cells; outside the widened ones', () => {
        expect(styled({ fade: false, outline: 2 })).toEqual({
          veil: [],
          cells: [],
          rails: [
            { x1: 209, y1: 50, x2: 209, y2: 250, width: 2 },
            { x1: 291, y1: 50, x2: 291, y2: 250, width: 2 },
            { x1: 50, y1: 115.67, x2: 450, y2: 115.67, width: 2 },
            { x1: 50, y1: 184.33, x2: 450, y2: 184.33, width: 2 },
          ],
        })
        expect(styled({ show: 'column', fade: false, widen: 10, outline: 1 })!.rails.map(l => l.x1)).toEqual([204.5, 295.5])
      })

      it('the band down another panel widens as the column does', () => {
        const m = model([
          { type: 'heatmap', z, showscale: false, hovercross: { show: 'column', widen: 10 } } as Trace,
          { type: 'scatter', mode: 'lines', x: [0, 1, 2, 3, 4], y: [1, 2, 3, 2, 1], yaxis: 'y2' },
        ], { hovermode: 'closest', yaxis: { domain: [0.4, 1] }, yaxis2: { domain: [0, 0.3] } })
        expect(hoverCross(m, { cell: { trace: 0, cell: [1, 2] } })!.bands.map(r2)).toEqual([{ x: 205, y: 190, width: 90, height: 60 }])
      })
    })

    it("a pinned point's: at its mark, as its hover's; a pinned cell's, as its hover's", () => {
      const m = strip('row+column')
      expect(hoverCross(m, pointCrossAt(m, { trace: 1, index: 2 }))).toEqual(hoverCross(m, hoverCrossAt(hoverPoints(m, { x: 252, y: 200 }))))
      expect(hoverCross(m, { cell: { trace: 0, cell: [1, 2] } })).toEqual(hoverCross(m, hoverCrossAt(hoverPoints(m, { x: 250, y: 110 }))))
      expect(pointCrossAt(m, { trace: 0, index: 0 })).toBe(null)
    })
  })
})
