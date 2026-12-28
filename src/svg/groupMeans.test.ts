import { describe, it, expect } from 'vitest'
import { withMeans } from '../plotly/means'
import { groupMeans, positionMeans, trailingGroupMeans, trailingMeans } from './groupMeans'
import { hoverPoints } from './hover'
import { hoverLabels } from './hoverLabels'
import type { MeasureText } from './legend'
import { layoutScene, type Scene } from './scene'
import { UnsupportedFeatureError, type Layout, type Trace } from './schema'

// plot area: x 50..450 (400px), y 50..250 (200px)
const LAYOUT: Layout = { width: 500, height: 300, margin: { l: 50, r: 50, t: 50, b: 50 }, showlegend: false }
const measure: MeasureText = (text, font) => ({ width: text.length * 6, height: font.size, ascent: 10, descent: 3 })
const scene = (data: Trace[], layout: Layout = {}): Scene =>
  layoutScene(data, { ...LAYOUT, ...layout }, { width: 500, height: 300, measureText: measure })
/** To 6 places (bar geometry's floating-point sums). */
const r6 = (v: number) => Math.round(v * 1e6) / 1e6

const bars = (name: string, y: (number | null)[], more: Partial<Trace> = {}): Trace => ({ type: 'bar', name, x: ['Jan', 'Feb'], y, ...more } as Trace)

describe('positionMeans', () => {
  it('averages each position over the values there, missing ones left out, in order of first appearance', () => {
    expect(positionMeans([
      { pos: [0, 1, 2], size: [10, 4, undefined] },
      { pos: [1, 0, 2], size: [8, 20, undefined] },
      { pos: [0, 3], size: [30, 5] },
    ])).toEqual([
      { pos: 0, mean: 20, n: 3 },
      { pos: 1, mean: 6, n: 2 },
      // (no values at 2: no mean)
      { pos: 3, mean: 5, n: 1 },
    ])
  })
})

describe('groupMeans', () => {
  it("averages the drawn bar traces' values by position, as given; not `legendonly` or `groupmean: false` ones, nor other axes", () => {
    const data: Trace[] = [
      bars("'20", [100, 200], { groupmean: false }),
      bars("'21", [10, null]),
      bars("'22", [30, 6]),
      bars("'23", [1000, 1000], { visible: 'legendonly' }),
      bars("'24", [1000, 1000], { visible: false }),
      bars('y2', [1000, 1000], { yaxis: 'y2' }),
      { type: 'scatter', x: ['Jan', 'Feb'], y: [1000, 1000] },
    ]
    expect(groupMeans(data)).toEqual([{ pos: 'Jan', mean: 20, n: 2 }, { pos: 'Feb', mean: 6, n: 1 }])
    expect(groupMeans(data, { yaxis: 'y2' })).toEqual([{ pos: 'Jan', mean: 1000, n: 1 }, { pos: 'Feb', mean: 1000, n: 1 }])
  })

  it('matches dates by time, and reads numeric strings', () => {
    const data: Trace[] = [
      { type: 'bar', x: [new Date(2024, 0, 1), new Date(2024, 1, 1)], y: ['3', 5] },
      { type: 'bar', x: [new Date(2024, 0, 1)], y: [7] },
    ]
    expect(groupMeans(data)).toEqual([{ pos: new Date(2024, 0, 1), mean: 5, n: 2 }, { pos: new Date(2024, 1, 1), mean: 5, n: 1 }])
  })

  it('horizontal bars: by y', () => {
    const data: Trace[] = [
      { type: 'bar', orientation: 'h', y: ['a', 'b'], x: [2, 4] },
      { type: 'bar', orientation: 'h', y: ['a', 'b'], x: [4, 8] },
    ]
    expect(groupMeans(data, { orientation: 'h' })).toEqual([{ pos: 'a', mean: 3, n: 2 }, { pos: 'b', mean: 6, n: 2 }])
  })
})

describe('layout.groupmeans: flat lines', () => {
  const data = [bars("'21", [2, 1]), bars("'22", [4, null]), bars("'23", [6, 3])]
  const yaxis = { range: [0, 10] as [number, number] }

  it("spans each month's group of bars (the slots of missing values too), at the drawn bars' mean; underlays first", () => {
    // Jan's mean 4 (y 250 - 4·20 = 170px), Feb's 2 (210px); 3 bars in 0.8 of each unit (200px): ±0.4 → 70..230px
    const s = scene(data, { barmode: 'group', yaxis, groupmeans: {} })
    expect(s.groupMeans!.calc.groups.map(g => ({ ...g, segments: g.segments.map(({ p0, s0, p1, s1 }) => [r6(p0), s0, r6(p1), s1]) }))).toEqual([
      { xaxis: 'x', yaxis: 'y', orientation: 'v', segments: [[-0.4, 4, 0.4, 4], [0.6, 2, 1.4, 2]] },
    ])
    const under = { fill: 'none', stroke: 'var(--pltly-paper-bg, #fff)', strokeWidth: 6, dasharray: '', opacity: 0.8, clip: 'xy' }
    const line = { fill: 'none', stroke: 'var(--pltly-text, #444)', strokeWidth: 3, dasharray: '', opacity: 1, clip: 'xy' }
    expect(s.groupMeans!.lines).toEqual([
      { i: 0, d: 'M70,170L230,170', ...under },
      { i: 1, d: 'M270,210L430,210', ...under },
      { i: 2, d: 'M70,170L230,170', ...line },
      { i: 3, d: 'M270,210L430,210', ...line },
    ])
  })

  it('wherever `bargap` and `bargroupgap` put the bars', () => {
    // 3 slots of 0.6 / 3, each bar 0.9 of its slot: the first starts 1.45 slots left of the month, the last ends 1.45 right
    const s = scene(data, { barmode: 'group', bargap: 0.4, bargroupgap: 0.1, yaxis, groupmeans: {} })
    expect(s.groupMeans!.calc.groups[0].segments.map(({ p0, p1 }) => [r6(p0), r6(p1)])).toEqual([[-0.29, 0.29], [0.71, 1.29]])
  })

  it("leaves out `legendonly` traces (the lines span the drawn bars) and `groupmean: false` ones (still spanned)", () => {
    const hidden = scene([...data, bars("'24", [100, 100], { visible: 'legendonly' })], { barmode: 'group', yaxis, groupmeans: {} })
    expect(hidden.groupMeans!.lines.slice(2).map(l => l.d)).toEqual(['M70,170L230,170', 'M270,210L430,210'])
    // 4 drawn bars, '20 left out of the mean: still ±0.4
    const excluded = scene([bars("'20", [100, 100], { groupmean: false }), ...data], { barmode: 'group', yaxis, groupmeans: {} })
    expect(excluded.groupMeans!.lines.slice(2).map(l => l.d)).toEqual(['M70,170L230,170', 'M270,210L430,210'])
  })

  it('takes colors, widths, a dash and opacities; underlay width 0 for none', () => {
    const s = scene(data, { barmode: 'group', yaxis, groupmeans: { line: { color: '#fff', width: 4, dash: 'dot', opacity: 0.7 }, underlay: { color: '#000', opacity: 0.5 } } })
    expect(s.groupMeans!.lines.map(l => [l.stroke, l.strokeWidth, l.dasharray, l.opacity])).toEqual([
      ['#000', 7, '', 0.5], ['#000', 7, '', 0.5], ['#fff', 4, '4px,4px', 0.7], ['#fff', 4, '4px,4px', 0.7],
    ])
    expect(scene(data, { barmode: 'group', yaxis, groupmeans: { underlay: { width: 0 } } }).groupMeans!.lines.map(l => l.strokeWidth)).toEqual([3, 3])
  })

  it('none without the option, with `visible: false`, or along stacks (reported)', () => {
    expect(scene(data, { barmode: 'group' }).groupMeans).toBe(undefined)
    expect(scene(data, { barmode: 'group', groupmeans: { visible: false } }).groupMeans).toBe(undefined)
    expect(() => scene(data, { barmode: 'stack', groupmeans: {} })).toThrow(new UnsupportedFeatureError('layout.groupmeans', "with `barmode: 'stack'`"))
  })

  it("don't widen the axes", () => {
    const ranges = (layout: Layout) => { const s = scene(data, { barmode: 'group', ...layout }); return [s.xaxis.range, s.yaxis.range] }
    expect(ranges({ groupmeans: {} })).toEqual(ranges({}))
  })

  it('horizontal bars: vertical lines', () => {
    const h: Trace[] = [
      { type: 'bar', orientation: 'h', y: ['a', 'b'], x: [2, 4] },
      { type: 'bar', orientation: 'h', y: ['a', 'b'], x: [4, 8] },
    ]
    const s = scene(h, { barmode: 'group', xaxis: { range: [0, 10] }, groupmeans: { underlay: { width: 0 } } })
    // a: mean 3 (x 50 + 3·40 = 170px), across ±0.4 of its unit around 200px (100px a unit, 250px at -0.5): 240..160px
    expect(s.groupMeans!.lines.map(l => l.d)).toEqual(['M170,240L170,160', 'M290,140L290,60'])
  })
})

describe('layout.groupmeans: hover', () => {
  const data = [bars("'21", [2, 1], { hovertemplate: '%{y} (avg %{groupmean})' }), bars("'22", [4, null]), bars("'23", [6, 3])]
  /** The unified box at Jan (x 150px): its title, and its rows. */
  const box = (layout: Layout) => {
    const m = scene(data, { barmode: 'group', hovermode: 'x unified', yaxis: { range: [0, 10] }, ...layout }).hover
    const u = hoverLabels(hoverPoints(m, { x: 150, y: 200 })!, m, measure).unified!
    return { title: u.title?.lines, rows: u.items.map(i => i.text.lines.join('/')) }
  }
  const rows = ["'21 : 2 (avg 4)", "'22 : 4", "'23 : 6"]

  it("`groupmeans.hovertemplate`: on the title, after the x label; `%{groupmean}` in a trace's `hovertemplate` and `unifiedhovertitle`", () => {
    expect(box({ groupmeans: { hovertemplate: 'avg %{groupmean:.1f}' } })).toEqual({ title: ['Jan · avg 4.0'], rows })
    expect(box({ groupmeans: {}, xaxis: { unifiedhovertitle: { text: '%{x}: %{groupmean}' } } })).toEqual({ title: ['Jan: 4'], rows })
    // without the option, no mean (plotly's fallback, `-`)
    expect(box({})).toEqual({ title: ['Jan'], rows: ["'21 : 2 (avg -)", "'22 : 4", "'23 : 6"] })
  })

  it('in hover events', () => {
    const m = scene(data, { barmode: 'group', hovermode: 'x unified', groupmeans: {} }).hover
    expect(hoverPoints(m, { x: 150, y: 200 })!.points.map(p => p.trace.kind === 'bar' && p.index !== null ? p.trace.groupmean?.row[p.index] : null)).toEqual([4, 4, 4])
  })
})

describe('trailingMeans', () => {
  it("averages each point with the `window - 1` series before it at its position; none where one's missing, or too few before", () => {
    expect(trailingMeans([
      { pos: [0, 1], size: [10, 4] },
      { pos: [0, 1], size: [20, 6] },
      // (no value at 1: neither this series' window nor the next's is full there)
      { pos: [1, 0], size: [undefined, 30] },
      { pos: [0, 1, 2], size: [40, 8, 1] },
    ], 2)).toEqual([
      [undefined, undefined],
      [15, 5],
      [undefined, 25],
      [35, undefined, undefined],
    ])
  })
})

describe('trailingGroupMeans', () => {
  it("per trace, by point: windows over the bar traces in data order, `legendonly` ones too (not drawn, still counted), not `groupmean: false` ones", () => {
    const data: Trace[] = [
      bars("'19", [10, 4], { visible: 'legendonly', showlegend: false }),
      bars("'20", [1000, 1000], { groupmean: false }),
      bars("'21", [20, null]),
      bars("'22", [30, 8]),
      { type: 'scatter', x: ['Jan', 'Feb'], y: [1000, 1000] },
    ]
    expect(trailingGroupMeans(data, 2)).toEqual([
      { trace: 0, means: [null, null] },
      { trace: 2, means: [15, null] },
      { trace: 3, means: [25, null] },
    ])
  })
})

describe('layout.groupmeans: trailing windows', () => {
  // '19 is there for the windows only
  const data = [
    bars("'19", [2, 2], { visible: 'legendonly', showlegend: false }),
    bars("'20", [4, 6], { hovertemplate: '%{y} (avg %{groupmean})' }),
    bars("'21", [6, null], { hovertemplate: '%{y} (avg %{groupmean})' }),
    bars("'22", [8, 8], { hovertemplate: '%{y} (avg %{groupmean})' }),
  ]
  const layout: Layout = { barmode: 'group', yaxis: { range: [0, 10] }, groupmeans: { window: 2, underlay: { width: 0 } } }

  it("a point over each drawn bar, at its 2-year mean, joined to the next year's; a missing value breaks the line", () => {
    // 3 drawn years in ±0.4 of each month: bar centers ∓0.2667 and 0; Feb '21 is missing, so its point and both its
    // windows' are, leaving no Feb segment
    const s = scene(data, layout)
    expect(s.groupMeans!.calc.groups[0].segments.map(({ p0, s0, p1, s1 }) => [r6(p0), s0, r6(p1), s1])).toEqual([
      [-0.266667, 3, 0, 5],
      [0, 5, 0.266667, 7],
    ])
    // Jan: (96.67px, 250 - 3·20) → (150px, 150) → (203.33px, 110)
    expect(s.groupMeans!.lines.map(l => l.d)).toEqual(['M96.67,190L150,150', 'M150,150L203.33,110'])
  })

  it("hover: each year's row its own mean; the title the month's", () => {
    const m = scene(data, { ...layout, hovermode: 'x unified', groupmeans: { ...layout.groupmeans, hovertemplate: 'avg %{groupmean:.1f}' } }).hover
    const u = hoverLabels(hoverPoints(m, { x: 150, y: 200 })!, m, measure).unified!
    expect({ title: u.title?.lines, rows: u.items.map(i => i.text.lines.join('/')) }).toEqual({
      title: ['Jan · avg 6.0'],
      rows: ["'20 : 4 (avg 3)", "'21 : 6 (avg 5)", "'22 : 8 (avg 7)"],
    })
  })
})

describe('withMeans (`pltly/plotly`) on the SVG backend', () => {
  // the year before '20 counts in the 2-year windows
  const years = [bars("'20", [4, 6]), bars("'21", [6, null]), bars("'22", [8, 8])]
  const prior = [[0, 2], [2, 2]]
  const unified = (data: Trace[], layout: Layout) => {
    const m = scene(data, { ...layout, barmode: 'group', hovermode: 'x unified', yaxis: { range: [0, 10] } }).hover
    const u = hoverLabels(hoverPoints(m, { x: 150, y: 200 })!, m, measure).unified!
    return { title: u.title?.lines, rows: u.items.map(i => i.text.lines.join('/')) }
  }

  it("a window: each row's trailing mean is the one its line is drawn at, the year before counted", () => {
    const { data, layout } = withMeans(years, { mode: '2', plot: 'group', prior })
    const s = scene(data, { ...layout, barmode: 'group', yaxis: { range: [0, 10] } })
    expect(s.groupMeans!.calc.groups[0].segments.map(({ s0, s1 }) => [s0, s1])).toEqual([[3, 5], [5, 7]])
    expect(unified(data, layout)).toEqual({ title: ['Jan'], rows: ["'20 : 4 (2-yr avg 3.0)", "'21 : 6 (2-yr avg 5.0)", "'22 : 8 (2-yr avg 7.0)"] })
  })

  it("`'all'`: the month's mean in the title; `'off'`: no lines", () => {
    const all = withMeans(years, { mode: 'all', plot: 'group', format: '.2f' })
    expect(unified(all.data, all.layout)).toEqual({ title: ['Jan · avg 6.00'], rows: ["'20 : 4", "'21 : 6", "'22 : 8"] })
    const off = withMeans(years, { mode: 'off', plot: 'group' })
    expect(scene(off.data, { ...off.layout, barmode: 'group' }).groupMeans).toEqual(undefined)
  })
})
