import { describe, it, expect } from 'vitest'
import { concatExtremes, findExtremes, getAutoRange } from './autorange'
import { barCrossTraceCalc, type BarInput, type TickForcing } from './bars'
import { combine, mix, parseColor, toRgbString, LIGHT_FRACTION } from '../core/color'
import { hoverPoints, placedEventPoint } from './hover'
import { layoutScene, marksInOrder, type LayoutSceneOpts, type Scene } from './scene'
import { UnsupportedFeatureError, type AnnotationLayout, type Datum, type Layout, type LineShape, type ScatterTrace, type ShapeLayout, type Trace, type Y2AxisLayout } from './schema'
import type { MeasureText } from './legend'
import { barTextBox, type BarText } from './barText'
import { sceneToSvg } from './static'

const { round } = Math
import { heatmap, histogram, images, scaleanchor, scattergl } from './modules'

const LAYOUT: Layout = { width: 500, height: 300, margin: { l: 50, r: 50, t: 50, b: 50 }, showlegend: false }
/** Deterministic text measurement: 6px per char, ascent 10, descent 3. */
/** What `fn` throws, as `<name>: <message>`. */
const msg = (fn: () => unknown) => {
  try { fn() } catch (e) { return `${(e as Error).name}: ${(e as Error).message}` }
  return 'no error'
}
const measureText: MeasureText = (text, font) => ({ width: text.length * 6, height: font.size, ascent: 10, descent: 3 })
/** Every module (`pltly/svg/modules`): what these figures draw. */
const modules = [heatmap, histogram, images, scaleanchor, scattergl]
const scene = (data: Trace[], layout: Layout = {}, opts: Partial<LayoutSceneOpts> = {}): Scene =>
  layoutScene(data, { ...LAYOUT, ...layout }, { width: 500, height: 300, measureText, modules, ...opts })

describe('findExtremes / getAutoRange (multi-extent autorange)', () => {
  it('keeps only non-superseded extremes', () => {
    // an unpadded extreme can't supersede a padded one, so both survive at the same value
    const a = findExtremes([0, 10], { padded: true }, 'linear')
    const b = findExtremes([0, 10], { padded: false, ppad: 8 }, 'linear')
    expect(concatExtremes([a, b])).toEqual({
      min: [{ val: 0, pad: 0, extrapad: true }, { val: 0, pad: 8, extrapad: false }],
      max: [{ val: 10, pad: 0, extrapad: true }, { val: 10, pad: 8, extrapad: false }],
    })
    // a more extreme, equally padded point replaces the other
    expect(concatExtremes([a, findExtremes([-5, 20], { padded: true }, 'linear')])).toEqual({
      min: [{ val: -5, pad: 0, extrapad: true }],
      max: [{ val: 20, pad: 0, extrapad: true }],
    })
  })

  it('picks the extreme pair needing the steepest value/pixel ratio', () => {
    // length 100: 5% extrapad = 5px. Big-pad point at 10 (pad 45 + 5) beats the bare 12 (pad 5).
    const ext = concatExtremes([
      findExtremes([0, 12], { padded: true }, 'linear'),
      findExtremes([10], { padded: true, ppad: 45 }, 'linear'),
    ])
    // candidates: (0,12): 12/90; (0,10+50px): 10/45 → wins
    expect(getAutoRange(ext, 100)).toEqual([0 - (10 / 45) * 5, 10 + (10 / 45) * 50])
  })

  it('clamps to zero for bars (`tozero`) and handles an empty axis', () => {
    expect(getAutoRange(findExtremes([3, 7], { padded: true, tozero: true }, 'linear'), 200)).toEqual([0, 7 + 7 / 190 * 10])
    expect(getAutoRange({ min: [], max: [] }, 200)).toBe(null)
  })

  it('ignores `tozero` on date axes', () => {
    expect(findExtremes([5, 9], { tozero: true }, 'date')).toEqual({
      min: [{ val: 5, pad: 0, extrapad: false }],
      max: [{ val: 9, pad: 0, extrapad: false }],
    })
  })
})

describe('barCrossTraceCalc', () => {
  const two: BarInput[] = [
    { orientation: 'v', pos: [1, 2], size: [4, -2] },
    { orientation: 'v', pos: [1, 2], size: [3, -1] },
  ]
  const spans = (mode: 'group' | 'stack' | 'overlay' | 'relative', forcing: TickForcing = {}) =>
    barCrossTraceCalc(two, { mode, gap: 0.5, groupgap: 0 }, 'linear', 'linear', forcing)
      .map(r => r.bars.map(b => [b.p0, b.p1, b.s0, b.s1]))

  it('group: splits the group width among overlapping traces', () => {
    expect(spans('group')).toEqual([
      [[0.75, 1, 0, 4], [1.75, 2, 0, -2]],
      [[1, 1.25, 0, 3], [2, 2.25, 0, -1]],
    ])
  })

  it('stack: cumulative bases regardless of sign', () => {
    expect(spans('stack')).toEqual([
      [[0.75, 1.25, 0, 4], [1.75, 2.25, 0, -2]],
      [[0.75, 1.25, 4, 7], [1.75, 2.25, -2, -3]],
    ])
  })

  it('relative: separate positive and negative stacks', () => {
    const r = barCrossTraceCalc(
      [{ orientation: 'v', pos: [1, 1], size: [4, -2] }, { orientation: 'v', pos: [1, 1], size: [-3, 5] }],
      { mode: 'relative', gap: 0.5, groupgap: 0 }, 'linear', 'linear', {},
    )
    expect(r.map(t => t.bars.map(b => [b.s0, b.s1]))).toEqual([[[0, 4], [0, -2]], [[-2, -5], [4, 9]]])
  })

  it('overlay: full width, independent bases; `width`/`offset` overrides', () => {
    const r = barCrossTraceCalc(
      [{ orientation: 'v', pos: [1, 2], size: [4, 2], width: 0.25 }, { orientation: 'v', pos: [1, 2], size: [3, 1], offset: 0.5 }],
      { mode: 'overlay', gap: 0.5, groupgap: 0 }, 'linear', 'linear', {},
    )
    expect(r.map(t => t.bars.map(b => [b.p0, b.p1, b.s0, b.s1]))).toEqual([
      [[0.875, 1.125, 0, 4], [1.875, 2.125, 0, 2]],
      [[1.5, 2, 0, 3], [2.5, 3, 0, 1]],
    ])
  })

  it('offset groups: traces in one share its slot; `base` lifts a bar off zero', () => {
    const r = barCrossTraceCalc([
      { orientation: 'v', pos: [1, 2], size: [4, 2], offsetIndex: 0, offsetGroups: 2 },
      { orientation: 'v', pos: [1, 2], size: [3, 1], offsetIndex: 1, offsetGroups: 2 },
      { orientation: 'v', pos: [1, 2], size: [1, 1], base: [3, 1], offsetIndex: 1, offsetGroups: 2 },
    ], { mode: 'group', gap: 0.5, groupgap: 0 }, 'linear', 'linear', {})
    expect(r.map(t => t.bars.map(b => [b.p0, b.p1, b.s0, b.s1]))).toEqual([
      [[0.75, 1, 0, 4], [1.75, 2, 0, 2]],
      [[1, 1.25, 0, 3], [2, 2.25, 0, 1]],
      [[1, 1.25, 3, 4], [2, 2.25, 1, 2]],
    ])
  })

  it('stack: a trace with a `base` stays out of the stack; group: so does one with an `offset`', () => {
    const calc = (mode: 'group' | 'stack', inputs: BarInput[]) => barCrossTraceCalc(inputs, { mode, gap: 0.5, groupgap: 0 }, 'linear', 'linear', {})
      .map(r => r.bars.map(b => [b.p0, b.p1, b.s0, b.s1]))
    expect(calc('stack', [
      { orientation: 'v', pos: [1], size: [2] },
      { orientation: 'v', pos: [1], size: [3], base: [5] },
      { orientation: 'v', pos: [1], size: [1] },
    ])).toEqual([[[0.75, 1.25, 0, 2]], [[0.75, 1.25, 5, 8]], [[0.75, 1.25, 2, 3]]])
    // the other trace is grouped alone, so it isn't split
    expect(calc('group', [
      { orientation: 'v', pos: [1, 2], size: [1, 1] },
      { orientation: 'v', pos: [1, 2], size: [1, 1], offset: -0.1 },
    ])).toEqual([[[0.75, 1.25, 0, 1], [1.75, 2.25, 0, 1]], [[0.9, 1.4, 0, 1], [1.9, 2.4, 0, 1]]])
  })

  it('forces a min dtick on the position axis when stacked traces overlap (fork semantics)', () => {
    const forcing: TickForcing = {}
    spans('stack', forcing)
    expect(forcing).toEqual({ minDtick: 1, forceTick0: 1 })
    const cancelled: TickForcing = { minDtick: 0 }
    spans('stack', cancelled)
    expect(cancelled).toEqual({ minDtick: 0 })
  })
})

describe('color', () => {
  it("mixes plotly's default grid color like tinycolor", () => {
    const grid = (bg: string) => toRgbString(mix(parseColor('#444')!, parseColor(bg)!, LIGHT_FRACTION))
    expect([grid('#fff'), grid('#f3f0e8'), grid('#000')]).toEqual(['rgb(238, 238, 238)', 'rgb(227, 224, 217)', 'rgb(6, 6, 6)'])
    expect(toRgbString(combine(parseColor('rgba(0,0,0,0)')!, parseColor('rgba(0,0,0,0)')!))).toBe('rgb(255, 255, 255)')
  })

  it('parses hex / rgb[a] / hsl[a], not names', () => {
    expect([parseColor('#abc'), parseColor('rgba(1, 2, 3, 0.5)'), parseColor('hsl(120, 100%, 25%)'), parseColor('steelblue')]).toEqual([
      { r: 170, g: 187, b: 204, a: 1 },
      { r: 1, g: 2, b: 3, a: 0.5 },
      { r: 0, g: 127.5, b: 0, a: 1 },
      null,
    ])
  })
})

describe('layoutScene', () => {
  it('lays out a lines trace: plot area, ranges, ticks, polyline', () => {
    const s = scene([{ type: 'scatter', mode: 'lines', x: [0, 1, 2], y: [0, 10, 5] }])
    expect(s.plot).toEqual({ x: 50, y: 50, width: 400, height: 200 })
    expect([s.xaxis.range, s.yaxis.range]).toEqual([[0, 2], [-10 / 180 * 10, 10 + 10 / 180 * 10]])
    expect(s.xaxis.ticks.map(t => [t.value, t.text, t.pos])).toEqual([
      [0, '0', 50], [0.5, '0.5', 150], [1, '1', 250], [1.5, '1.5', 350], [2, '2', 450],
    ])
    expect(s.scatters[0].line!.segments).toEqual([[[50, 240], [250, 60], [450, 150]]])
    expect(s.scatters[0].markers).toBe(null)
  })

  it("a `range` that isn't two finite values autoranges (plotly `getAutorangeDflt`), unless `autorange: false`", () => {
    // hbt's CrowdingChart, when no series matches its filters: the empty `Math.min` / `max` give these
    const data: Trace[] = [{ type: 'scatter', mode: 'lines', x: [0, 1, 2], y: [0, 10, 5] }]
    const auto = scene(data).yaxis.range
    const ranges = ([[Infinity, -Infinity], [0, -Infinity], [NaN, 3], [null, null]] as const).map(range => scene(data, { yaxis: { range: range as never } }).yaxis.range)
    expect(ranges).toEqual([auto, auto, auto, auto])
    expect(msg(() => scene(data, { yaxis: { range: [0, Infinity], autorange: false } })))
      .toBe("UnsupportedFeatureError: layout.yaxis.range ([0,null] with `autorange: false` (plotly's `cleanRange` fallbacks aren't supported))")
  })

  it("a `null` end autoranges only that end (plotly's partial autorange, `'min'` / `'max'`); the other is `range`'s", () => {
    const data: Trace[] = [{ type: 'scatter', mode: 'lines', x: [0, 1, 2], y: [0, 10, 5] }]
    const [lo, hi] = scene(data).yaxis.range
    expect([
      scene(data, { yaxis: { range: [-2, null] } }).yaxis.range,
      scene(data, { yaxis: { autorange: 'max', range: [-2, null] } }).yaxis.range,
      scene(data, { yaxis: { range: [null, 20] } }).yaxis.range,
      // plotly drops a range that doesn't fit `autorange`, and autoranges both ends
      scene(data, { yaxis: { autorange: 'max', range: [-2, 20] } }).yaxis.range,
      scene(data, { yaxis: { autorange: 'min', range: [-2, null] } }).yaxis.range,
      scene(data, { yaxis: { autorange: true, range: [-2, null] } }).yaxis.range,
      scene(data, { yaxis: { autorange: 'max' } }).yaxis.range,
    ]).toEqual([[-2, hi], [-2, hi], [lo, 20], [lo, hi], [lo, hi], [lo, hi], [lo, hi]])
    // a date axis's end, as plotly reads a date string: its wall clock
    const dates: Trace[] = [{ type: 'scatter', mode: 'lines', x: ['2024-01-01', '2024-01-05', '2024-01-10'], y: [1, 2, 3] }]
    const x = scene(dates, { xaxis: { range: ['2024-01-03', null] } }).xaxis.range
    expect(x).toEqual([Date.UTC(2024, 0, 3), scene(dates).xaxis.range[1]])
  })

  it("`minallowed` / `maxallowed` cut a range past them, given or autoranged (plotly `limitRange`); in the scene as `bounds`", () => {
    const data: Trace[] = [{ type: 'scatter', mode: 'lines', x: [0, 1, 2], y: [0, 10, 5] }]
    const [lo, hi] = scene(data).yaxis.range
    const y = (yaxis: Layout['yaxis']) => { const { range, bounds } = scene(data, { yaxis }).yaxis; return { range, bounds } }
    expect([
      y({ range: [-5, 20], minallowed: 0, maxallowed: 12 }),
      y({ minallowed: 0 }),
      y({ maxallowed: 8 }),
      y({ range: [2, 6], minallowed: 0, maxallowed: 12 }),
      y({ range: [20, -5], minallowed: 0, maxallowed: 12 }),
      // (empty past a bound: a unit inside it)
      y({ range: [20, 30], maxallowed: 12 }),
      y({ range: [2, 6] }),
    ]).toEqual([
      { range: [0, 12], bounds: [0, 12] },
      { range: [0, hi], bounds: [0, null] },
      { range: [lo, 8], bounds: [null, 8] },
      { range: [2, 6], bounds: [0, 12] },
      { range: [12, 0], bounds: [0, 12] },
      { range: [11, 12], bounds: [null, 12] },
      { range: [2, 6], bounds: undefined },
    ])
    // a date axis's, as plotly reads a date string: its wall clock
    const dates: Trace[] = [{ type: 'scatter', mode: 'lines', x: ['2024-01-01', '2024-01-05', '2024-01-10'], y: [1, 2, 3] }]
    const { range, bounds } = scene(dates, { xaxis: { minallowed: '2024-01-03', maxallowed: '2024-01-08' } }).xaxis
    expect({ range, bounds }).toEqual({ range: [Date.UTC(2024, 0, 3), Date.UTC(2024, 0, 8)], bounds: [Date.UTC(2024, 0, 3), Date.UTC(2024, 0, 8)] })
  })

  it('splits lines at gaps unless `connectgaps`', () => {
    const data = (connectgaps: boolean): Trace[] => [{ type: 'scatter', mode: 'lines', connectgaps, x: [0, 1, 2, 3], y: [1, null, 2, 3] }]
    expect(scene(data(false)).scatters[0].line!.segments.map(s => s.length)).toEqual([1, 2])
    expect(scene(data(true)).scatters[0].line!.segments.map(s => s.length)).toEqual([3])
  })

  it('excludes hidden traces from marks and autorange; `visible:false` skips a color slot', () => {
    const s = scene([
      { type: 'scatter', mode: 'markers', x: [0, 1], y: [0, 1] },
      { type: 'scatter', mode: 'markers', visible: false, x: [0, 1], y: [0, 100] },
      { type: 'scatter', mode: 'markers', visible: 'legendonly', x: [0, 1], y: [0, 100] },
      { type: 'scatter', mode: 'markers', x: [0, 1], y: [1, 0] },
    ])
    expect(s.scatters.map(m => [m.trace, m.markers!.color])).toEqual([[0, '#1f77b4'], [3, '#2ca02c']])
    expect(s.yaxis.range[1] < 2).toBe(true)
  })

  it('bars: no gridlines on the position axis, zeroline on the value axis', () => {
    const s = scene([{ type: 'bar', x: [1, 2, 3], y: [3, 1, 2] }])
    expect([s.xaxis.grid, s.xaxis.zeroline, s.yaxis.zeroline!.segments]).toEqual([null, null, [{ x1: 50, y1: 250, x2: 450, y2: 250 }]])
    // x range [0.5, 3.5] over 400px; bars 0.8 wide (bargap 0.2), unsnapped since the gap is nonzero
    const r2 = (v: number) => Math.round(v * 100) / 100
    expect(s.bars[0].rects.map(r => [r.x, r2(r.x + r.width), r.y, r2(r.y + r.height)])).toEqual([
      [63.33, 170, 250 - 3 * 200 / (3 + 3 / 190 * 10), 250],
      [196.67, 303.33, 250 - 1 * 200 / (3 + 3 / 190 * 10), 250],
      [330, 436.67, 250 - 2 * 200 / (3 + 3 / 190 * 10), 250],
    ].map(([a, b, c, d]) => [a, b, r2(c), d]))
  })

  it('themes unset colors via CSS custom properties; explicit colors win', () => {
    const themed = scene([{ type: 'scatter', mode: 'lines', x: [0, 1], y: [0, 1] }])
    expect([themed.paperBg, themed.plotBg, themed.yaxis.grid!.color, themed.yaxis.font!.color]).toEqual([
      'var(--pltly-paper-bg, #fff)', 'var(--pltly-plot-bg, #fff)', 'var(--pltly-grid, rgb(238, 238, 238))', 'var(--pltly-text, #444)',
    ])
    const explicit = scene([{ type: 'scatter', mode: 'lines', x: [0, 1], y: [0, 1] }], { paper_bgcolor: '#111', yaxis: { gridcolor: '#333' }, font: { color: '#ddd' } })
    expect([explicit.paperBg, explicit.yaxis.grid!.color, explicit.yaxis.font!.color]).toEqual(['#111', '#333', '#ddd'])
  })

  it('`themeColors` fill in unset colors, else plotly\'s defaults, instead of CSS hooks', () => {
    const colors = (themeColors: LayoutSceneOpts['themeColors'], layout: Layout = {}) => {
      const s = scene([{ type: 'scatter', mode: 'lines', x: [-1, 1], y: [0, 1] }], { yaxis: { showline: true, ticks: 'outside' }, ...layout }, { themeColors })
      return [s.paperBg, s.plotBg, s.font.color, s.yaxis.font!.color, s.yaxis.grid!.color, s.yaxis.line!.color, s.yaxis.tickMarks!.color, s.xaxis.zeroline!.color]
    }
    expect(colors({})).toEqual(['#fff', '#fff', '#444', '#444', 'rgb(238, 238, 238)', '#444', '#444', '#444'])
    expect(colors({ paper: '#111', plot: '#222', text: '#ddd', grid: '#333', line: '#555', zeroline: '#666' }))
      .toEqual(['#111', '#222', '#ddd', '#ddd', '#333', '#555', '#555', '#666'])
    // like plotly's, the default grid is the axis color, faint over the background
    expect(colors({ paper: '#111', plot: '#222' })[4]).toBe(scene([{ type: 'scatter', y: [0, 1] }], { paper_bgcolor: '#111', plot_bgcolor: '#222' }).yaxis.grid!.color)
    expect(colors({ paper: '#111', text: '#ddd', grid: '#333' }, { paper_bgcolor: '#eee', font: { color: 'red' }, yaxis: { gridcolor: 'blue', showline: true, ticks: 'outside' } }))
      .toEqual(['#eee', '#fff', 'red', 'red', 'blue', '#444', '#444', '#444'])
  })

  it("minor gridlines' default color: the grid's, 67% of the way to the background (black's, without a grid); themeable when the grid's is", () => {
    const line: Trace[] = [{ type: 'scatter', mode: 'lines', x: [0, 1], y: [0, 1] }]
    const minorGrid = (yaxis: Layout['yaxis'], opts: Partial<LayoutSceneOpts> = {}) =>
      scene(line, { yaxis: { ...yaxis, minor: { showgrid: true } } }, opts).yaxis.minorGrid!.color
    expect([
      minorGrid({}),
      minorGrid({}, { themeColors: {} }),
      minorGrid({}, { themeColors: { grid: '#333', plot: '#000', paper: '#000' } }),
      minorGrid({}, { themeColors: { minorgrid: '#123' } }),
      minorGrid({ gridcolor: '#ccc' }),
      minorGrid({ gridcolor: '#ccc' }, { themeColors: { minorgrid: '#123' } }),
      minorGrid({ showgrid: false }),
    ]).toEqual([
      'var(--pltly-minor-grid, rgb(249, 249, 249))',
      'rgb(249, 249, 249)',
      'rgb(17, 17, 17)',
      '#123',
      'rgb(238, 238, 238)',
      'rgb(238, 238, 238)',
      'var(--pltly-minor-grid, rgb(171, 171, 171))',
    ])
    // (a color it can't mix, as plotly can't)
    const msg = (f: () => unknown) => { try { f(); return null } catch (e) { return String(e) } }
    expect([
      msg(() => minorGrid({ gridcolor: 'var(--my-grid)' })),
      msg(() => scene(line, { yaxis: { gridcolor: 'var(--my-grid)', minor: { showgrid: true, gridcolor: '#eee' } } })),
    ]).toEqual([
      'UnsupportedFeatureError: layout.yaxis.minor.gridcolor (default minor grid color needs hex/rgb/hsl grid and background colors; set `minor.gridcolor` explicitly)',
      null,
    ])
  })
})

describe('layoutScene: category axes, tick angles, automargin, title', () => {
  it('autotypes string data to category; categories in first-seen order over visible traces', () => {
    const s = scene([
      { type: 'bar', x: ['B', 'A', 'C'], y: [1, 2, 3] },
      { type: 'bar', x: ['D', 'A'], y: [4, 5], visible: 'legendonly' },
      { type: 'bar', x: ['E', 'B'], y: [6, 7] },
    ], { barmode: 'stack' })
    expect([s.xaxis.type, s.xaxis.categories, s.xaxis.range, s.xaxis.ticks.map(t => t.text)]).toEqual([
      'category', ['B', 'A', 'C', 'E'], [-0.5, 3.5], ['B', 'A', 'C', 'E'],
    ])
    // 'B' stacks trace 3 on trace 1 (index 0); 'E' is index 3
    expect(s.bars.map(b => b.rects.map(r => r.i))).toEqual([[0, 1, 2], [0, 1]])
    expect(s.bars[1].rects[1].y + s.bars[1].rects[1].height).toBe(s.bars[0].rects[0].y)
  })

  it("plotly's autotype: twice as many distinct categories (or dates) as numbers", () => {
    const type = (x: (string | number)[]) => scene([{ type: 'scatter', x, y: x.map((_, i) => i) }]).xaxis.type
    expect([
      type(['a', 'b', '1']),
      type(['a', 'b', 'c', '1']),
      type(['1', '2', '3']),
      type(['2024-01-01', '2024-02-01', '2024-03-01', 3]),
      type(['2024-01-01', '2024-02-01', 3]),
    ]).toEqual(['linear', 'category', 'linear', 'date', 'linear'])
  })

  it('rotated labels carry their `rotate`; `tickangle` is taken mod 360 into (−180, 180]', () => {
    const s = scene([{ type: 'bar', x: ['ab', 'cd'], y: [1, 2] }], { xaxis: { tickangle: 315 } })
    expect([s.xaxis.tickAngle, s.xaxis.ticks.map(t => t.label && [t.label.anchor, t.label.rotate?.angle])]).toEqual([-45, [['end', -45], ['end', -45]]])
  })

  it('automargin: the bottom margin settles where it fits the (rotated) labels + 12px pad', () => {
    const data: Trace[] = [{ type: 'bar', x: ['a very long category', 'b'], y: [1, 2] }]
    const plain = scene(data, { margin: { l: 50, r: 50, t: 50, b: 20 }, xaxis: { tickangle: -90 } })
    const auto = scene(data, { margin: { l: 50, r: 50, t: 50, b: 20 }, xaxis: { tickangle: -90, automargin: true } })
    expect(plain.plot).toEqual({ x: 50, y: 50, width: 400, height: 230 })
    // −90°: the 20-char label (120px) hangs below the axis line; pad = min(12, margins) = 12
    const bottom = Math.max(...auto.xaxis.ticks.map(t => t.label!.box.bottom))
    const plotBottom = auto.plot.y + auto.plot.height
    expect([auto.plot.x, auto.plot.y, auto.plot.width, Math.round(bottom - plotBottom + 12)]).toEqual([50, 50, 400, 300 - plotBottom])
    expect(auto.plot.height).toBeLessThan(230)
  })

  it("`layout.barautoangle` (pltly's): the way `textangle: 'auto'` turns inside labels; strict mode takes `90` / `-90`", () => {
    // (40 bars, a long label each: too wide across, they're turned)
    const data: Trace[] = [{ type: 'bar', x: Array.from({ length: 40 }, (_, i) => i), y: Array(40).fill(10), text: 'a long label', textposition: 'inside' }]
    const angles = (layout: Layout) => [...new Set(scene(data, layout).bars[0].texts.map(t => t.angle))]
    expect([angles({}), angles({ barautoangle: 90 }), angles({ barautoangle: -90 })]).toEqual([[90], [90], [-90]])
    expect(msg(() => scene(data, { barautoangle: 45 } as unknown as Layout))).toBe('UnsupportedFeatureError: layout.barautoangle (value 45)')
  })

  it('automargin grows a margin past `layout.margin`, never below it: a wide enough margin keeps the plot area still as the labels change', () => {
    const bars = (ys: number[]): Trace[] => [{ type: 'bar', x: ['a', 'b'], y: ys }]
    // (`1,500`-style labels, then `200`-style ones: a hovered trace soloed by `visible`)
    const xs = (l: number) => [[1500, 1200], [200, 150]].map(ys => scene(bars(ys), { margin: { l, r: 20, t: 20, b: 40 }, yaxis: { automargin: true } }).plot.x)
    const [narrow, wide] = [xs(10), xs(60)]
    expect(narrow[0]).toBeGreaterThan(narrow[1])
    expect(wide).toEqual([60, 60])
  })

  it('`layout.title`: centered in the top margin (y auto), 1.4× the font; `<br>` lines', () => {
    const s = scene([{ type: 'scatter', x: [1, 2], y: [1, 2] }], { title: { text: 'Hello<br>world' } })
    expect(s.title).toEqual({ text: 'Hello<br>world', lines: ['Hello', 'world'], x: 250, y: 25, dy: 0, anchor: 'middle', font: { family: '"Open Sans", verdana, arial, sans-serif', size: 17, color: 'var(--pltly-text, #444)' } })
    const t = scene([{ type: 'scatter', x: [1, 2], y: [1, 2] }], { title: { text: 'T', x: 0, xref: 'paper', y: 1, yref: 'paper', yanchor: 'bottom', pad: { b: 4, l: 3 } } }).title!
    expect([t.x, t.y, t.dy, t.anchor]).toEqual([53, 46, 0, 'start'])
    expect(scene([{ type: 'scatter', x: [1, 2], y: [1, 2] }], { title: { text: '  ' } }).title).toBe(null)
  })

  it("`<span style>` in text (ctbk's export title); other CSS, and other tags, still throw", () => {
    const text = 'Rides<br><span style="font-size: 15px; color: #666">ctbk.dev</span>'
    expect(scene([{ type: 'scatter', x: [1, 2], y: [1, 2] }], { title: { text } }).title!.lines).toEqual(['Rides', '<span style="font-size: 15px; color: #666">ctbk.dev</span>'])
    const lines = (text: string) => {
      try { return scene([{ type: 'scatter', x: [1, 2], y: [1, 2] }], { title: { text } }).title!.lines } catch (e) { return e instanceof UnsupportedFeatureError ? e.message : e }
    }
    expect([
      lines('a <span style="font-weight: bold">b</span>'),
      lines('<span style="text-decoration: underline">b</span>'),
      lines('<span style="font-size: 1.2em">b</span>'),
      lines('<span class="x">b</span>'),
    ]).toEqual([
      ['a <span style="font-weight: bold">b</span>'],
      'layout.title.text (value "<span style=\\"text-decoration: under...)',
      'layout.title.text (value "<span style=\\"font-size: 1.2em\\">b</...)',
      'layout.title.text (value "<span class=\\"x\\">b</span>")',
    ])
  })
})

describe('date inputs', () => {
  const at = (x: Datum[], layout: Layout = {}) => {
    const s = scene([{ mode: 'lines', x, y: [1, 2] }], layout)
    return { range: s.xaxis.range, points: s.scatters[0].line!.segments.flat().map(([px]) => px) }
  }
  const utc = (m: number, d: number) => Date.UTC(2024, m, d)

  it('`Date`s and epoch ms are their local wall-clock time, like the matching string', () => {
    const layout: Layout = { xaxis: { type: 'date' } }
    const expected = { range: [utc(0, 1), utc(1, 1)], points: [50, 450] }
    expect([
      at(['2024-01-01', '2024-02-01'], layout),
      at([new Date(2024, 0, 1), new Date(2024, 1, 1)], layout),
      at([new Date(2024, 0, 1).getTime(), new Date(2024, 1, 1).getTime()], layout),
      at([new Date(2024, 0, 1), new Date(2024, 1, 1)]),
    ]).toEqual([expected, expected, expected, expected])
  })

  it('in `range` too', () => {
    const range = (a: Date | number, b: Date | number) => at(['2024-01-01', '2024-02-01'], { xaxis: { range: [a, b] } }).range
    expect([
      range(new Date(2024, 0, 10), new Date(2024, 0, 20)),
      range(new Date(2024, 0, 10).getTime(), new Date(2024, 0, 20).getTime()),
    ]).toEqual([[utc(0, 10), utc(0, 20)], [utc(0, 10), utc(0, 20)]])
  })
})

describe('shapes', () => {
  // the plot area spans x 50–450, y 50–250 (`LAYOUT`)
  const xy: Layout = { xaxis: { range: [0, 10] }, yaxis: { range: [0, 5] } }
  const shapes = (list: ShapeLayout[], layout: Layout = xy) => scene([{ mode: 'lines', x: [0, 10], y: [0, 5] }], { ...layout, shapes: list }).shapes

  it('draws lines and rects at axis and paper positions, with defaults', () => {
    expect(shapes([
      { type: 'line', x0: 5, x1: 5, y0: 0, y1: 1, yref: 'paper', line: { color: '#333', width: 1, dash: 'dot' } },
      { x0: 0, x1: 5, y0: 0, y1: 5 },
    ])).toEqual({
      below: [],
      above: [
        { i: 0, d: 'M250,250L250,50', fill: 'none', stroke: '#333', strokeWidth: 1, dasharray: '3px,3px', opacity: 1, clip: 'x' },
        { i: 1, d: 'M50,250H250V50H50Z', fill: 'rgba(0,0,0,0)', stroke: 'var(--pltly-line, #000)', strokeWidth: 2, dasharray: '', opacity: 1, clip: 'xy' },
      ],
    })
  })

  it('orders layers: below (paper-referenced first), then above', () => {
    const at = { x0: 1, x1: 2, y0: 0, y1: 1 }
    const { below, above } = shapes([
      { ...at, layer: 'below' },
      { ...at },
      { ...at, layer: 'below', yref: 'paper' },
      { ...at, layer: 'above', xref: 'paper', yref: 'paper' },
    ])
    expect([below, above].map(l => l.map(s => [s.i, s.clip]))).toEqual([[[2, 'x'], [0, 'xy']], [[1, 'xy'], [3, null]]])
  })

  it('widens autorange on the axes it refers to, padded by half the line', () => {
    const ranges = (list: ShapeLayout[]) => {
      const s = scene([{ mode: 'lines', x: [0, 10], y: [1, 5] }], { shapes: list })
      return [s.xaxis.range, s.yaxis.range]
    }
    const [x, y] = ranges([])
    expect(ranges([{ type: 'line', xref: 'paper', x0: 0, x1: 1, y0: 20, y1: 20, line: { width: 0 } }])[0]).toEqual(x)
    expect(ranges([{ type: 'line', yref: 'paper', x0: 20, x1: 20, y0: 0, y1: 1, line: { width: 0 } }])).toEqual([[0, 20], y])
    expect(ranges([{ type: 'line', yref: 'paper', x0: 20, x1: 20, y0: 0, y1: 1, line: { width: 0 }, visible: false }])).toEqual([x, y])
  })

  it("draws paths, and sizes in px from an anchor (`*sizemode: 'pixel'`)", () => {
    // 40px per unit on both axes
    expect(shapes([
      { type: 'path', path: 'M 1,1 L 3,1 L 2,3 Z', fillcolor: '#abc' },
      // hbt's tear: across the plot, 2.5px either side of its middle
      { type: 'path', xref: 'paper', yref: 'paper', ysizemode: 'pixel', yanchor: 0.5, path: 'M 0,0 L 0.5,2.5 L 1,-2.5', line: { width: 1 } },
      // 10px either side of x 5, 4px either side of y 2.5
      { type: 'line', xsizemode: 'pixel', ysizemode: 'pixel', xanchor: 5, yanchor: 2.5, x0: -10, x1: 10, y0: -4, y1: 4 },
      // a path without `type`; params past a command's count are dropped
      { path: 'M 0,0 L 10,5,7' },
    ]).above.map(s => [s.d, s.fill, s.clip])).toEqual([
      ['M90,210L170,210L130,130Z', '#abc', 'xy'],
      ['M50,150L250,147.5L450,152.5', 'rgba(0,0,0,0)', null],
      ['M240,154L260,146', 'none', 'xy'],
      ['M50,250L450,50', 'rgba(0,0,0,0)', 'xy'],
    ])
  })

  it("doesn't draw a path it can't read", () => {
    expect(shapes([{ path: 'M 1' }, { path: 'M 1,a' }, { type: 'path' }, { path: 'M 1,1', xsizemode: 'pixel' }]).above).toEqual([])
  })

  it("autorange: a path's drawn points (not its control points); px-sized shapes, the anchor, padded by the px they reach", () => {
    const ranges = (list: ShapeLayout[]) => {
      const s = scene([{ mode: 'lines', x: [0, 10], y: [1, 5] }], { shapes: list })
      return [s.xaxis.range, s.yaxis.range].map(r => r.map(v => +v.toFixed(4)))
    }
    // the `Q`'s control point (30, 30) is past both
    expect(ranges([{ type: 'path', path: 'M 0,0 Q 30,30 20,0', line: { width: 0 } }])).toEqual(ranges([{ x0: 0, x1: 20, y0: 0, y1: 0, line: { width: 0 } }]))
    // y 8, and 31px above it (30, and half the line): y spans 1 (with its 5%, 10px) to 8 in 200 - 10 - 31 px
    const m = 7 / 159
    expect(ranges([{ type: 'line', ysizemode: 'pixel', yanchor: 8, y0: 0, y1: 30, x0: 1, x1: 2 }])[1]).toEqual([1 - 10 * m, 8 + 31 * m].map(v => +v.toFixed(4)))
  })

  it('on category axes, numbers are positions and names their category', () => {
    const d = (x0: number | string) => scene([{ type: 'bar', x: ['a', 'b', 'c'], y: [1, 2, 3] }], { shapes: [{ type: 'line', x0, x1: x0, y0: 0, y1: 1, yref: 'paper' }] }).shapes.above[0]?.d
    expect(d('b')).toEqual(d(1))
    expect(d('nope')).toEqual(undefined)
  })

  it('skips a shape without a usable position', () => {
    expect(shapes([{ type: 'line', x0: 1, x1: 2, y0: 1 }, { x0: 1, x1: null, y0: 0, y1: 1 }])).toEqual({ below: [], above: [] })
  })

  it('rejects what it cannot draw, naming the shape', () => {
    const error = (s: object) => {
      try { shapes([{ x0: 1, x1: 2, y0: 1, y1: 2 }, s as ShapeLayout]) } catch (e) { return e instanceof UnsupportedFeatureError ? e.attribute : e }
    }
    expect([
      { type: 'circle' }, { fillrule: 'evenodd' }, { yref: 'y3' }, { xref: 'x domain' }, { x0shift: 0.5 }, { label: { text: 'a' } }, { layer: 'between' }, { line: { shape: 'x' } },
    ].map(error)).toEqual([
      'layout.shapes[1].type', 'layout.shapes[1].fillrule', 'layout.shapes[1].yref', 'layout.shapes[1].xref', 'layout.shapes[1].x0shift', 'layout.shapes[1].label', 'layout.shapes[1].layer', 'layout.shapes[1].line.shape',
    ])
  })
})

describe('scatter fills', () => {
  // the plot area spans x 50–450, y 50–250 (`LAYOUT`): 100px per x unit, 50px per y unit
  const sq: Layout = { xaxis: { range: [0, 4] }, yaxis: { range: [0, 4] }, hovermode: false }
  const lines = (x: Datum[], y: Datum[], extra: Partial<ScatterTrace> = {}): ScatterTrace => ({ type: 'scatter', mode: 'lines', x, y, ...extra })
  const fills = (data: Trace[], layout: Layout = sq) => scene(data, layout).scatters.map(m => m.fills)
  const lower = lines([1, 2, 3], [1, 1, 1])
  const upper = lines([1, 2, 3], [2, 3, 2], { fill: 'tonexty' })

  it('`toself` closes each run; by default it takes the line color at half opacity', () => {
    expect(fills([lines([0, 1, 1, null, 2, 3, 3], [0, 0, 2, null, 1, 1, 3], { fill: 'toself', line: { color: '#ff0000' } })])).toEqual([[
      { trace: 0, d: 'M50,250L150,250L150,150ZM250,200L350,200L350,100Z', color: 'rgba(255, 0, 0, 0.5)' },
    ]])
  })

  it('`fillcolor` defaults to the line, else the marker, else the trace color; the line to a scalar `marker.color`', () => {
    const colors = (t: Partial<ScatterTrace>) => {
      const m = scene([lines([0, 1], [0, 1], { fill: 'toself', ...t })], sq).scatters[0]
      return [m.fills[0].color, m.line?.color ?? null]
    }
    expect([
      colors({}),
      colors({ marker: { color: '#00ff00' } }),
      colors({ mode: 'markers', marker: { color: '#0000ff' } }),
      colors({ mode: 'none', line: { color: '#ff0000' } }),
      colors({ fillcolor: 'rgba(1, 2, 3, 0.2)' }),
      colors({ line: { color: 'transparent' } }),
    ]).toEqual([
      ['rgba(31, 119, 180, 0.5)', '#1f77b4'],
      ['rgba(0, 255, 0, 0.5)', '#00ff00'],
      ['rgba(0, 0, 255, 0.5)', null],
      ['rgba(31, 119, 180, 0.5)', null],
      ['rgba(1, 2, 3, 0.2)', '#1f77b4'],
      ['rgba(0, 0, 0, 0.5)', 'transparent'],
    ])
  })

  it('`tozeroy` runs from zero under the last point to zero under the first, then along the trace, across gaps', () => {
    expect(fills([lines([1, 2, null, 3], [1, 3, null, 2], { fill: 'tozeroy' })])).toEqual([[
      { trace: 0, d: 'M350,250L150,250L150,200L250,100L350,150', color: 'rgba(31, 119, 180, 0.5)' },
    ]])
  })

  it('`tonexty` fills down to the trace before it, drawn with that trace (under its line); a first one fills to zero', () => {
    expect(fills([lower, upper])).toEqual([
      [{ trace: 1, d: 'M150,150L250,100L350,150L350,200L250,200L150,200Z', color: 'rgba(255, 127, 14, 0.5)' }],
      [],
    ])
    expect(fills([upper])).toEqual([[{ trace: 0, d: 'M350,250L150,250L150,150L250,100L350,150', color: 'rgba(31, 119, 180, 0.5)' }]])
  })

  it('`tonext` adds the previous path, reversed, so a ring is left unfilled inside', () => {
    expect(fills([lines([0, 4, 4, 0, 0], [0, 0, 4, 4, 0]), lines([1, 3, 3, 1, 1], [1, 1, 3, 3, 1], { fill: 'tonext' })])).toEqual([
      [{ trace: 1, d: 'M150,200L350,200L350,100L150,100L150,200ZM50,250L50,50L450,50L450,250L50,250Z', color: 'rgba(255, 127, 14, 0.5)' }],
      [],
    ])
  })

  it('links to the last trace shown before it, on its y axis and `zorder`', () => {
    const holders = (data: Trace[], layout: Layout = {}) => scene(data, { ...sq, ...layout }).scatters.flatMap(m => m.fills.map(f => [m.trace, f.trace]))
    expect([
      holders([lower, { ...lower, visible: 'legendonly' }, upper]),
      holders([lower, { ...lower, yaxis: 'y2' }, upper], { yaxis2: { overlaying: 'y', side: 'right' } }),
      holders([lower, { ...upper, zorder: 1 }]),
      holders([lines([1, 2, 3], [1, 1, 1], { mode: 'markers' }), upper]),
      holders([lower, upper, lines([1, 2, 3], [3, 4, 3], { fill: 'tonexty' })]),
    ]).toEqual([
      [[0, 2]],
      [[0, 2]],
      [[1, 1]],
      [],
      [[0, 1], [1, 2]],
    ])
  })

  it('autorange: to zero along the fill (unless the trace closes on itself), unpadded across it', () => {
    const ranges = (data: Trace[]) => {
      const s = scene(data, { hovermode: false })
      return [s.xaxis.range, s.yaxis.range].map(r => r.map(v => Number(v.toFixed(4))))
    }
    const r4 = (v: number) => Number(v.toFixed(4))
    expect([
      ranges([upper]),
      ranges([lower, upper]),
      ranges([lines([1, 2, 1], [1, 2, 1], { fill: 'tozeroy' })]),
      ranges([lines([1, 2, 3], [1, 3, 2], { fill: 'tozerox' })]),
    ]).toEqual([
      [[1, 3], [0, r4(3 + 3 * 10 / 190)]],
      [[1, 3], [r4(1 - 2 * 10 / 180), r4(3 + 2 * 10 / 180)]],
      [[1, 2], [r4(1 - 10 / 180), r4(2 + 10 / 180)]],
      [[0, r4(3 + 3 * 20 / 380)], [1, 3]],
    ])
  })

  it("`clickmode`: `'event'` and `'none'`; `'select'` is unsupported", () => {
    const error = (clickmode: unknown) => {
      try { scene([lines([0, 1], [0, 1])], { clickmode } as Layout); return null } catch (e) { return e instanceof UnsupportedFeatureError ? e.attribute : e }
    }
    expect(['event', 'none', 'select', 'event+select'].map(error)).toEqual([null, null, 'layout.clickmode', 'layout.clickmode'])
  })

  it('hover on fills is unsupported; a trace that only hovers on fills drops out of hover', () => {
    const error = (t: Partial<ScatterTrace>, layout: Layout = {}) => {
      try { scene([lines([0, 1], [0, 1], t)], layout) } catch (e) { return e instanceof UnsupportedFeatureError ? e.attribute : e }
    }
    expect([
      error({ fill: 'toself' }),
      error({ fill: 'toself', hoverinfo: 'skip' }),
      error({ fill: 'toself', hoveron: 'points' }),
      error({ fill: 'toself' }, { hovermode: false }),
      error({ mode: 'lines+markers', fill: 'tonext' }),
      error({ fill: 'tonexty' }),
    ]).toEqual(['scatter.hoveron', undefined, undefined, undefined, 'scatter.hoveron', undefined])
    const warnings: string[] = []
    const s = scene([lines([0, 1], [0, 1], { fill: 'toself' }), lines([0, 1], [1, 0])], {}, { strict: false, warn: w => warnings.push(w) })
    expect([s.hover.traces.map(t => t.index), warnings]).toEqual([[1], ['pltly/svg: ignoring unsupported scatter.hoveron (hover on fills)']])
  })

  it("hover color: the fill's, when there's no visible line or marker", () => {
    const s = scene([
      lines([0, 1], [0, 1], { mode: 'none', fill: 'tozeroy' }),
      lines([0, 1], [0, 1], { fill: 'tozeroy', line: { color: 'transparent' }, fillcolor: '#abcdef' }),
      lines([0, 1], [0, 1]),
      lines([0, 1], [0, 1], { mode: 'none' }),
    ])
    expect(s.hover.traces.map(t => t.color)).toEqual(['rgba(31, 119, 180, 0.5)', '#abcdef', '#2ca02c', ''])
  })

  it('legend: reversed by default when a trace fills to the next (even one not in the legend)', () => {
    const names = (data: Trace[], layout: Layout = {}) => scene(data, { showlegend: true, ...layout }).legend!.items.map(it => it.text.lines[0])
    const a = lines([0, 1], [0, 1], { name: 'a' })
    const b = lines([0, 1], [1, 2], { name: 'b' })
    expect([
      names([a, { ...b, fill: 'tonexty' }]),
      names([a, b, lines([0, 1], [2, 3], { fill: 'tonextx', showlegend: false })]),
      names([a, { ...b, fill: 'tonext', hoveron: 'points' }]),
      names([a, { ...b, fill: 'tonexty' }], { legend: { traceorder: 'normal' } }),
    ]).toEqual([['b', 'a'], ['b', 'a'], ['a', 'b'], ['a', 'b']])
  })

  it('legend: a swatch under the line, raised a bit without markers (more without a line)', () => {
    const s = scene([
      lines([0, 1], [0, 1], { fill: 'tozeroy' }),
      lines([0, 1], [0, 1], { mode: 'none', fill: 'tozeroy' }),
      lines([0, 1], [0, 1], { mode: 'lines+markers', fill: 'tozeroy' }),
      lines([0, 1], [0, 1]),
    ], { showlegend: true })
    expect(s.legend!.items.map(it => [it.fill && [it.fill.x - it.x, it.fill.y - it.y, it.fill.width, it.fill.height, it.fill.color], it.line && it.line.y - it.y])).toEqual([
      [[5, -2, 30, 6, 'rgba(31, 119, 180, 0.5)'], -2],
      [[5, -3, 30, 6, 'rgba(255, 127, 14, 0.5)'], null],
      [[5, 0, 30, 6, 'rgba(44, 160, 44, 0.5)'], 0],
      [null, 0],
    ])
  })
})

describe('stacked scatters', () => {
  // the plot area spans x 50–450, y 50–250 (`LAYOUT`): 100px per x unit, 50px per y unit
  const sq: Layout = { xaxis: { range: [0, 4] }, yaxis: { range: [0, 4] } }
  // B lacks x = 2: the stack adds a 0 there
  const stacked: Trace[] = [
    { type: 'scatter', x: [1, 2, 3], y: [1, 1, 1], stackgroup: 's' },
    { type: 'scatter', x: [1, 3], y: [1, 1], stackgroup: 's' },
  ]

  it('each trace draws at the running total, filling down to the one below; no markers by default', () => {
    const s = scene(stacked, sq)
    expect(s.scatters.map(m => [m.line?.segments, m.markers])).toEqual([
      [[[[150, 200], [250, 200], [350, 200]]], null],
      [[[[150, 150], [250, 200], [350, 150]]], null],
    ])
    expect(s.scatters[0].fills).toEqual([
      { trace: 0, d: 'M350,250L150,250L150,200L250,200L350,200', color: 'rgba(31, 119, 180, 0.5)' },
      { trace: 1, d: 'M150,150L250,200L350,150L350,200L250,200L150,200Z', color: 'rgba(255, 127, 14, 0.5)' },
    ])
  })

  it('`groupnorm: percent` scales each x to 100', () => {
    const pct = scene(stacked.map(t => ({ ...t, groupnorm: 'percent' })) as Trace[], { xaxis: { range: [0, 4] }, yaxis: { range: [0, 100] } })
    expect(pct.scatters.map(m => m.line?.segments)).toEqual([
      [[[150, 150], [250, 50], [350, 150]]],
      [[[150, 50], [250, 50], [350, 50]]],
    ])
  })

  it('autorange reaches 0', () => {
    expect(scene(stacked).yaxis.range).toEqual([0, 2.1052631578947367])
  })

  it("hover shows each trace's own value; a point the stack added has no index", () => {
    const s = scene(stacked, { ...sq, hovermode: 'x unified' })
    expect(hoverPoints(s.hover, { x: 250, y: 150 })?.points.map(p => [p.trace.index, p.index, p.yLabelVal])).toEqual([
      [0, 1, 1],
      [1, null, 0],
    ])
  })

  it('`line-ns` markers, on the plot and in the legend', () => {
    const s = scene([{ type: 'scatter', mode: 'markers', x: [1, 2], y: [0, 0], marker: { symbol: 'line-ns', size: 6, line: { width: 1, color: '#444' } } }], { ...sq, showlegend: true })
    expect([s.scatters[0].markers, s.legend?.items[0].marker]).toEqual([
      { points: [{ i: 0, x: 136, y: 250 }, { i: 1, x: 222, y: 250 }], r: 3, symbol: 'line-ns', color: '#1f77b4', opacity: 1, line: { color: '#444', width: 1 } },
      { x: 420.88, y: 64.5, r: 3, symbol: 'line-ns', color: '#1f77b4', opacity: 1, lineColor: '#444', lineWidth: 1 },
    ])
  })

  it("bubbles: a radius per point, by `sizemode` / `sizeref` / `sizemin`; plotly's bubble defaults; the legend at the sizes' mean", () => {
    const bubble = (marker: ScatterTrace['marker']): ScatterTrace => ({ type: 'scatter', mode: 'markers', x: [1, 2, 3, 4], y: [1, 2, 3, 4], marker })
    const s = scene([
      bubble({ size: [10, null, 0, 40] }),
      bubble({ size: [9, 16, 4, 0], sizemode: 'area', sizeref: 0.5, sizemin: 3 }),
    ], { ...sq, showlegend: true })
    // diameters / 2; areas: √(size / 2 / sizeref), at least `sizemin`; a missing or zero size: no marker
    const radii = [[5, 0, 0, 20], [3, 4, 3, 0]]
    expect(s.scatters.map(m => [m.markers!.points.map(p => p.r), m.markers!.opacity, m.markers!.line])).toEqual([
      [radii[0], 0.7, { color: '#fff', width: 1 }],
      [radii[1], 0.7, { color: '#fff', width: 1 }],
    ])
    expect(s.hover.traces.map(t => t.kind === 'scatter' && t.mrc)).toEqual(radii)
    // means of the numbers (50 / 3, 29 / 4), bounded to 16, halved
    expect(s.legend?.items.map(i => i.marker?.r)).toEqual([8, 3.625])
  })
})

describe('layout.images', () => {
  // the plot area spans x 50–450, y 50–250: 100px per x unit, 50px per y unit
  const sq: Layout = { xaxis: { range: [0, 4] }, yaxis: { range: [0, 4] } }
  const line: Trace = { type: 'scatter', mode: 'lines', x: [0, 4], y: [0, 4] }

  it('sizes and anchors, by layer; sizing → `preserveAspectRatio`; clipped to the axes they sit on', () => {
    const s = scene([line], {
      ...sq,
      images: [
        { source: 'a.png', xref: 'x', yref: 'y', x: 1, y: 2, sizex: 1, sizey: 2, xanchor: 'center', yanchor: 'middle' },
        { source: 'b.png', x: 1, y: 1, sizex: 0.25, sizey: 0.5, xanchor: 'right', yanchor: 'bottom', sizing: 'fill', opacity: 0.5 },
        { source: 'c.png', xref: 'x', y: 0, sizex: 2, sizey: 0.5, layer: 'below', sizing: 'stretch' },
        { source: 'd.png', xref: 'x', yref: 'y', x: 3, y: 1, sizex: 1, sizey: 1, layer: 'below' },
        { x: 0.5, y: 0.5, sizex: 1, sizey: 1 },
        { source: 'e.png', visible: false },
      ],
    })
    const img = (i: number, href: string, x: number, y: number, width: number, height: number, preserveAspectRatio: string, clip: 'x' | 'xy' | null, opacity = 1) =>
      ({ i, href, x, y, width, height, preserveAspectRatio, opacity, clip })
    expect(s.images).toEqual({
      // x 0 at the left edge, y 0 (paper) at the bottom: the box hangs below it from its top
      belowPaper: [img(2, 'c.png', 50, 250, 200, 100, 'none', 'x')],
      belowAxes: [img(3, 'd.png', 350, 200, 100, 50, 'xMinYMin', 'xy')],
      above: [
        img(0, 'a.png', 100, 100, 100, 100, 'xMidYMid', 'xy'),
        img(1, 'b.png', 350, -50, 100, 100, 'xMaxYMax slice', null, 0.5),
      ],
    })
  })
})

describe('scatter labels, marker outlines', () => {
  // the plot area spans x 50–450, y 50–250: 100px per x unit, 50px per y unit
  const sq: Layout = { xaxis: { range: [0, 4] }, yaxis: { range: [0, 4] }, hovermode: false, font: { family: 'f', size: 10, color: '#000' } }
  const pt = (extra: Partial<ScatterTrace> = {}): ScatterTrace => ({ type: 'scatter', mode: 'text', x: [1], y: [1], text: ['a'], ...extra })
  const labels = (data: Trace[], layout: Layout = sq) => scene(data, layout).scatters.map(m => m.texts.map(({ i, x, y, anchor, lines }) => [i, x, y, anchor, lines]))

  it('labels sit around their points, clear of the markers (plotly `textPointPosition`)', () => {
    expect(labels([
      pt(),
      pt({ textposition: 'top center' }),
      pt({ mode: 'markers+text', marker: { size: 8 }, textposition: 'top center' }),
      pt({ mode: 'markers+text', marker: { size: 8 }, textposition: 'bottom right' }),
      pt({ textposition: 'middle left' }),
      pt({ text: ['a<br>b'], textposition: 'top center' }),
      pt({ text: ['a<br>b'] }),
    ])).toEqual([
      [[0, 150, 202.5, 'middle', ['a']]],
      [[0, 150, 197.5, 'middle', ['a']]],
      // radius 4 → clear by 4 / 0.8 + 1 = 6
      [[0, 150, 191.5, 'middle', ['a']]],
      [[0, 156, 213.5, 'start', ['a']]],
      [[0, 150, 202.5, 'end', ['a']]],
      [[0, 150, 184.5, 'middle', ['a', 'b']]],
      [[0, 150, 196, 'middle', ['a', 'b']]],
    ])
  })

  it('text: per point, numbers as strings, blanks skipped; `texttemplate` over the point, `%{x}` / `%{y}` as on hover', () => {
    const x = ['2024-01-01', '2024-02-01', '2024-03-01']
    const dated: Layout = { ...sq, xaxis: { type: 'date' }, yaxis: { range: [0, 4] } }
    const texts = (t: Partial<ScatterTrace>, layout: Layout = dated) => scene([pt({ x, y: [1, 2, 3], ...t })], layout).scatters[0].texts.map(l => [l.i, l.lines.join('|')])
    expect([
      texts({ text: ['a', '', 3] }),
      texts({ text: [null, 'b'] }),
      texts({ text: 'all' }),
      texts({ text: ['a', 'b', 'c'], texttemplate: '%{text}: %{y:.1f}' }),
      texts({ texttemplate: '%{x}<br><b>%{y}</b>', text: undefined }),
      texts({ texttemplate: '%{customdata}', customdata: ['p', 'q', 'r'] }),
    ]).toEqual([
      [[0, 'a'], [2, '3']],
      [[1, 'b']],
      [[0, 'all'], [1, 'all'], [2, 'all']],
      [[0, 'a: 1.0'], [1, 'b: 2.0'], [2, 'c: 3.0']],
      [[0, 'Jan 1, 2024|<b>1</b>'], [1, 'Feb 1, 2024|<b>2</b>'], [2, 'Mar 1, 2024|<b>3</b>']],
      [[0, 'p'], [1, 'q'], [2, 'r']],
    ])
  })

  it('`textposition` and `textfont` per point; fonts default to `layout.font`', () => {
    const s = scene([pt({ x: [1, 2], y: [1, 1], text: ['a', 'b'], textposition: ['top center', 'bottom center'], textfont: { size: [20, 8], color: ['#f00', '#0f0'] } }), pt()], sq)
    expect(s.scatters.map(m => m.texts.map(t => [t.y, t.font]))).toEqual([
      [[195, { family: 'f', size: 20, color: '#f00' }], [206, { family: 'f', size: 8, color: '#0f0' }]],
      [[202.5, { family: 'f', size: 10, color: '#000' }]],
    ])
  })

  it('`cliponaxis: false`: markers and labels unclipped; out-of-range points hidden on every trace on those axes', () => {
    const y2: Layout = { ...sq, yaxis2: { overlaying: 'y', side: 'right', range: [0, 4] } }
    const s = scene([
      pt({ mode: 'markers+text', x: [1, 5], y: [1, 1], text: ['in', 'out'], cliponaxis: false }),
      pt({ mode: 'markers', x: [1, 5], y: [1, 1] }),
      pt({ mode: 'markers', x: [1, 5], y: [1, 1], yaxis: 'y2' }),
    ], y2)
    expect(s.scatters.map(m => [m.clip, m.markers!.points.map(p => p.i), m.texts.map(t => t.i)])).toEqual([
      [false, [0], [0]],
      [true, [0], []],
      [true, [0, 1], []],
    ])
    // a trace that doesn't read `cliponaxis` (lines only) doesn't hide anything
    const lineOnly = scene([pt({ mode: 'lines', x: [1, 5], y: [1, 1], cliponaxis: false }), pt({ mode: 'markers', x: [1, 5], y: [1, 1] })], sq)
    expect(lineOnly.scatters.map(m => m.markers?.points.map(p => p.i) ?? null)).toEqual([null, [0, 1]])
  })

  it('x autorange: padded with labels, as with markers (plotly `calcAxisExpansion`)', () => {
    const xRange = (t: Partial<ScatterTrace>) => scene([pt({ x: [0, 18], y: [0, 1], text: ['a', 'b'], ...t })], {}).xaxis.range
    expect([xRange({ mode: 'lines' }), xRange({ mode: 'lines+text' }), xRange({ mode: 'text' })]).toEqual([[0, 18], [-1, 19], [-1, 19]])
  })

  it('`marker.line`: an outline, 0 wide by default; its color defaults to a line color that differs from the marker\'s, else #444', () => {
    const outline = (t: Partial<ScatterTrace>) => scene([pt({ mode: 'markers', ...t })], sq).scatters[0].markers!.line
    expect([
      outline({}),
      outline({ marker: { line: { width: 2 } } }),
      outline({ marker: { color: '#f00', line: { width: 1 } }, line: { color: '#00f' } }),
      outline({ marker: { line: { width: 1 } }, line: { color: '#00f' } }),
      outline({ marker: { line: { width: 1, color: '#0f0' } } }),
    ]).toEqual([
      { color: '#444', width: 0 },
      { color: '#444', width: 2 },
      { color: '#00f', width: 1 },
      // the marker takes the line's color, so the outline doesn't
      { color: '#444', width: 1 },
      { color: '#0f0', width: 1 },
    ])
  })

  it('hover color: the line with lines and labels; an outline when the marker is transparent; none for labels alone', () => {
    const s = scene([
      pt({ mode: 'lines+text', line: { color: '#123456' } }),
      pt({ mode: 'markers', marker: { color: 'transparent', line: { width: 1, color: '#abcdef' } } }),
      pt({ mode: 'markers', marker: { color: 'rgba(255, 0, 0, 0.1)' } }),
      pt({ mode: 'text' }),
    ], { ...sq, hovermode: 'closest' })
    expect(s.hover.traces.map(t => t.color)).toEqual(['#123456', '#abcdef', 'rgba(255, 0, 0, 0.3)', ''])
  })

  it('legend: an "Aa" sample for labels alone, in their first position and font; outlines up to 5px', () => {
    const s = scene([
      pt({ name: 'labels', textposition: ['top center', 'bottom center'], textfont: { color: ['#f00', '#0f0'], family: 'g' } }),
      pt({ name: 'line', mode: 'lines+text' }),
      pt({ name: 'outlined', mode: 'markers', marker: { line: { width: 8, color: '#0f0' } } }),
    ], { ...sq, showlegend: true })
    expect(s.legend!.items.map(it => [
      it.sample && { ...it.sample, x: it.sample.x - it.x, y: it.sample.y - it.y },
      it.marker && [it.marker.lineColor, it.marker.lineWidth],
    ])).toEqual([
      [{ x: 20, y: -2.5, anchor: 'middle', lines: ['Aa'], font: { family: 'g', size: 10, color: '#f00' } }, null],
      [null, null],
      [null, ['#0f0', 5]],
    ])
  })

  it('validates `mode` as a flaglist, and `textposition`', () => {
    const error = (t: Partial<ScatterTrace>) => {
      try {
        scene([pt(t)], sq)
        return undefined
      } catch (e) {
        return (e as UnsupportedFeatureError).attribute
      }
    }
    expect([
      error({ mode: 'text+lines+markers' as ScatterTrace['mode'] }),
      error({ mode: 'lines+lines' as ScatterTrace['mode'] }),
      error({ mode: 'lines+none' as ScatterTrace['mode'] }),
      error({ textposition: 'top' as ScatterTrace['textposition'] }),
      error({ textposition: ['top left', 'center'] as ScatterTrace['textposition'] }),
    ]).toEqual([undefined, 'scatter.mode', 'scatter.mode', 'scatter.textposition', 'scatter.textposition'])
  })
})

describe('yaxis2', () => {
  const line = (y: number[], yaxis?: 'y2') => ({ type: 'scatter' as const, mode: 'lines' as const, x: [0, 1], y, yaxis })
  const right = { overlaying: 'y', side: 'right' } as const

  it("shares `yaxis`'s plot area, on its own range and side", () => {
    const s = scene([line([0, 10]), line([1000, 2000], 'y2')], { yaxis2: { ...right, range: [1000, 2000], dtick: 500 } })
    expect(s.yaxis2 && { side: s.yaxis2.side, range: s.yaxis2.range, ticks: s.yaxis2.ticks.map(t => [t.text, t.pos, t.label?.anchor]) }).toEqual({
      side: 'right',
      range: [1000, 2000],
      ticks: [['1000', 250, 'start'], ['1500', 150, 'start'], ['2000', 50, 'start']],
    })
    expect(s.scatters.map(m => m.line!.segments[0].map(p => p[1]))).toEqual([[240, 60], [250, 50]])
  })

  it('is drawn only when something is on it, as is `yaxis`', () => {
    const drawn = (data: Trace[], layout: Layout = {}) => {
      const s = scene(data, { yaxis2: right, ...layout })
      return [s.yaxis.ticks.length > 0, !!s.yaxis2]
    }
    const shape = { type: 'line', x0: 0, x1: 1, y0: 1, y1: 1 } as const
    expect([
      drawn([line([0, 1])]),
      drawn([line([0, 1], 'y2')]),
      drawn([line([0, 1]), { ...line([0, 1], 'y2'), visible: 'legendonly' }]),
      drawn([line([0, 1])], { shapes: [{ ...shape, yref: 'y2' }] }),
      drawn([line([0, 1], 'y2')], { shapes: [shape] }),
    ]).toEqual([[true, false], [false, true], [true, true], [true, true], [false, true]])
  })

  it('`visible: false` draws nothing for an axis, nor makes margin for it, but keeps its range', () => {
    const drawn = (visible?: boolean) => {
      const s = scene([line([0, 10]), line([1000, 2000], 'y2')], { yaxis2: { ...right, visible, automargin: true, title: { text: 'Ratio' } }, margin: { l: 50, r: 0, t: 50, b: 50 } })
      const y2 = s.yaxis2!
      return { ticks: y2.ticks.length, line: !!y2.line, title: !!y2.title, right: 500 - s.plot.x - s.plot.width, range: y2.range.map(v => Number(v.toFixed(2))) }
    }
    expect([drawn(), drawn(false)]).toEqual([
      { ticks: 6, line: false, title: true, right: 39, range: [944.44, 2055.56] },
      { ticks: 0, line: false, title: false, right: 0, range: [944.44, 2055.56] },
    ])
  })

  it("overlaying, takes `yaxis`'s domain over its own (plotly `linkSubplots`)", () => {
    const s = scene([line([0, 1]), line([0, 1], 'y2')], { yaxis: { domain: [0, 0.5] }, yaxis2: { ...right, domain: [0.5, 1] } })
    expect([s.subplots, s.yaxis2!.ticks.map(t => t.pos)]).toEqual([[{ id: 'xy', xaxis: 'x', yaxes: ['y', 'y2'], x: 50, y: 150, width: 400, height: 100 }], s.yaxis.ticks.map(t => t.pos)])
  })

  describe('without `overlaying`: a panel of its own', () => {
    // `y` over [0, 0.6] of the plot height (y 130–250), `y2` over [0.75, 1] (y 50–100)
    const stacked: Layout = {
      xaxis: { range: [0, 1], dtick: 0.5 },
      yaxis: { domain: [0, 0.6], range: [0, 10], dtick: 5 },
      yaxis2: { domain: [0.75, 1], range: [100, 200], dtick: 50 },
    }
    const s = scene([line([0, 10]), line([100, 200], 'y2')], stacked)

    it('lays the panels out by their domains, `y2` on the left by default', () => {
      expect([s.subplots, s.plot]).toEqual([[
        { id: 'xy', xaxis: 'x', yaxes: ['y'], x: 50, y: 130, width: 400, height: 120 },
        { id: 'xy2', xaxis: 'x', yaxes: ['y2'], x: 50, y: 50, width: 400, height: 50 },
      ], { x: 50, y: 130, width: 400, height: 120 }])
      expect({ side: s.yaxis2!.side, ticks: s.yaxis2!.ticks.map(t => [t.text, t.pos, t.label?.anchor]) }).toEqual({
        side: 'left',
        ticks: [['100', 100, 'end'], ['150', 75, 'end'], ['200', 50, 'end']],
      })
      expect(s.scatters.map(m => m.line!.segments[0].map(p => p[1]))).toEqual([[250, 130], [100, 50]])
    })

    it("draws `x`'s gridlines and zeroline in both panels, each y axis's in its own", () => {
      expect([s.xaxis, s.yaxis, s.yaxis2!].map(a => [a.grid?.segments, a.zeroline?.segments])).toEqual([
        [
          [{ x1: 250, y1: 130, x2: 250, y2: 250 }, { x1: 250, y1: 50, x2: 250, y2: 100 }],
          [{ x1: 50, y1: 130, x2: 50, y2: 250 }, { x1: 50, y1: 50, x2: 50, y2: 100 }],
        ],
        [[{ x1: 50, y1: 190, x2: 450, y2: 190 }], [{ x1: 50, y1: 250, x2: 450, y2: 250 }]],
        [[{ x1: 50, y1: 75, x2: 450, y2: 75 }], undefined],
      ])
    })

    it("hides `x`'s zeroline in a panel whose y axis has its line there", () => {
      const s = scene([line([0, 10]), line([100, 200], 'y2')], { ...stacked, yaxis2: { ...stacked.yaxis2, showline: true } })
      expect(s.xaxis.zeroline?.segments).toEqual([{ x1: 50, y1: 130, x2: 50, y2: 250 }])
    })

    it("clips shapes on `y2` to its panel (plotly's `xy2`)", () => {
      const s = scene([line([0, 10]), line([100, 200], 'y2')], { ...stacked, shapes: [{ yref: 'y2', x0: 0, x1: 1, y0: 120, y1: 180 }, { xref: 'paper', yref: 'y2', x0: 0, x1: 1, y0: 120, y1: 180 }] })
      expect(s.shapes.above.map(sh => [sh.d, sh.clip])).toEqual([['M50,90H450V60H50Z', 'xy2'], ['M50,90H450V60H50Z', 'y2']])
    })
  })
})

describe('xaxis2, `scaleanchor` (tomat JointHistPlot)', () => {
  // points on `x` / `y` (x 50–350, y 150–250), counts along x above them (`x` / `y2`: y 50–130) and along y beside
  // them (`x2` / `y`: x 370–450); `y` anchored to `x`'s scale
  const joint: Layout = {
    hovermode: 'closest',
    xaxis: { domain: [0, 0.75], range: [0, 60], dtick: 20 },
    yaxis: { domain: [0, 0.5], range: [0, 60], dtick: 20, scaleanchor: 'x' },
    xaxis2: { domain: [0.8, 1], range: [0, 10], dtick: 5 },
    yaxis2: { domain: [0.6, 1], range: [0, 10], dtick: 5 },
  }
  const data: Trace[] = [
    { type: 'scatter', mode: 'markers', x: [10, 30, 50], y: [12, 30, 48] },
    { type: 'bar', x: [10, 30, 50], y: [4, 8, 2], yaxis: 'y2' },
    { type: 'bar', x: [3, 9, 6], y: [10, 30, 50], orientation: 'h', xaxis: 'x2' },
  ]
  const s = scene(data, joint)

  it("a panel per axis pair in use, each axis's own domain; the main one first", () => {
    expect(s.subplots.map(p => ({ ...p, width: +p.width.toFixed(9) }))).toEqual([
      { id: 'xy', xaxis: 'x', yaxes: ['y'], x: 50, y: 150, width: 300, height: 100 },
      { id: 'xy2', xaxis: 'x', yaxes: ['y2'], x: 50, y: 50, width: 300, height: 80 },
      { id: 'x2y', xaxis: 'x2', yaxes: ['y'], x: 370, y: 150, width: 80, height: 100 },
    ])
  })

  it("`scaleanchor`: x (5 px per unit to y's 1.67) widens about its center until they match", () => {
    expect([s.constraints, s.xaxis.range, s.yaxis.range]).toEqual([[{ y: 1, x: 1 }], [-60, 120], [0, 60]])
  })

  it('each axis along its anchor: `x2` below `y`, `y2` left of `x`', () => {
    expect([
      s.xaxis2!.ticks.map(t => [t.text, t.pos, t.label?.y]),
      s.yaxis2!.ticks.map(t => [t.text, t.pos, t.label?.x]),
    ]).toEqual([
      [['0', 370, s.xaxis.ticks[0].label?.y], ['5', 410, s.xaxis.ticks[0].label?.y], ['10', 450, s.xaxis.ticks[0].label?.y]],
      [['0', 130, s.yaxis.ticks[0].label?.x], ['5', 90, s.yaxis.ticks[0].label?.x], ['10', 50, s.yaxis.ticks[0].label?.x]],
    ])
  })

  it("an axis sits along its anchor (default: the other letter's first in use), not its panel: on a 2×2 grid, `x2` (only on `x2` / `y2`) below `y`", () => {
    const pts = (xaxis: 'x' | 'x2', yaxis: 'y' | 'y2'): Trace => ({ type: 'scatter', mode: 'markers', x: [0, 1], y: [0, 1], xaxis, yaxis })
    const grid = scene([pts('x', 'y'), pts('x', 'y2'), pts('x2', 'y2')], {
      xaxis: { domain: [0, 0.45] },
      xaxis2: { domain: [0.55, 1] },
      yaxis: { domain: [0, 0.45] },
      yaxis2: { domain: [0.55, 1] },
    })
    // `y` spans y 140–250, `y2` 50–140
    expect([grid.subplots.map(p => p.id), grid.xaxis.ticks[0].label!.y, grid.xaxis2!.ticks[0].label!.y]).toEqual([['xy', 'xy2', 'x2y2'], 263, 263])
  })

  it("marks on their panel's axes", () => {
    const r2 = (v: number) => +v.toFixed(2)
    expect([
      s.scatters.map(m => [m.xaxis, m.yaxis, m.markers!.points.map(p => [r2(p.x), r2(p.y)])]),
      s.bars.map(b => [b.xaxis, b.yaxis, b.rects.map(r => [r.x, r.x + r.width, r.y, r.y + r.height].map(r2))]),
    ]).toEqual([
      // x: 300px over [-60, 120]; y: 100px over [0, 60]
      [['x', 'y', [[166.67, 230], [200, 200], [233.33, 170]]]],
      [
        // 16 units wide (0.8 of 20): 26.67px; `y2`: 80px over [0, 10], from 130
        ['x', 'y2', [[153.33, 180, 98, 130], [186.67, 213.33, 66, 130], [220, 246.67, 114, 130]]],
        // `x2`: 80px over [0, 10], from 370; 16 units of `y`: 26.67px
        ['x2', 'y', [[370, 394, 220, 246.67], [370, 442, 186.67, 213.33], [370, 418, 153.33, 180]]],
      ],
    ])
  })

  it('hover: the panel under the pointer, its own trace; events place points on their own axes', () => {
    const at = (x: number, y: number) => {
      const r = hoverPoints(s.hover, { x, y })
      return r && r.points.map(p => [p.trace.index, p.index, placedEventPoint(p, s.hover).xpx, placedEventPoint(p, s.hover).ypx].map(v => typeof v === 'number' ? +v.toFixed(2) : v))
    }
    expect([at(200, 200), at(420, 200), at(200, 80), at(400, 80)]).toEqual([
      [[0, 1, 200, 200]],
      [[2, 1, 442, 200]],
      [[1, 1, 200, 66]],
      null,
    ])
  })
})

describe('annotations', () => {
  // the plot area spans x 50–450, y 50–250 (`LAYOUT`); text is 6px per char, 13px high
  const xy: Layout = { xaxis: { range: [0, 10] }, yaxis: { range: [0, 5] } }
  const annotate = (list: AnnotationLayout[], layout: Layout = xy) => scene([{ mode: 'lines', x: [0, 10], y: [0, 5] }], { ...layout, annotations: list })
  const boxes = (list: AnnotationLayout[], layout?: Layout) => annotate(list, layout).annotations.map(a => [a.i, a.x, a.y])

  it('centers a text box on its point, with defaults', () => {
    expect(annotate([{ x: 5, y: 2.5, text: 'abcd', showarrow: false, font: { size: 10 } }]).annotations).toEqual([{
      i: 0,
      // 24 × 13 text + 2 × (1 border + 1 pad) per side → 28 × 17, around (250, 150)
      x: 236,
      y: 142,
      rotate: null,
      opacity: 1,
      bg: { x: 0.5, y: 0.5, width: 27, height: 16, fill: 'rgba(0,0,0,0)', stroke: 'rgba(0,0,0,0)', strokeWidth: 1 },
      text: { lines: ['abcd'], x: 14, y: 12, anchor: 'middle', font: { size: 10, family: expect.any(String), color: expect.any(String) } },
      arrow: null,
      captureEvents: false,
      hover: null,
    }])
  })

  it("`annotationoverlap: 'hide'`: from the highest `priority` down, each one overlapping one kept is dropped", () => {
    // 40px per x unit: 'abcd' is 24px wide, so labels 20px apart overlap, 40px apart don't
    const at = (x: number, priority?: number): AnnotationLayout => ({ x, y: 2.5, text: 'abcd', showarrow: false, priority })
    const kept = (list: AnnotationLayout[], extra: Layout = {}) => annotate(list, { ...xy, annotationoverlap: 'hide', ...extra }).annotations.map(a => a.i)
    const list = [at(5), at(5.5, 1), at(6.5)]
    expect([
      annotate(list).annotations.map(a => a.i),
      kept(list, { annotationoverlap: 'show' }),
      kept(list),
      // ties: the earlier one
      kept([at(5), at(5.5)]),
    ]).toEqual([[0, 1, 2], [0, 1, 2], [1, 2], [0]])
  })

  it("`annotationoverlap: 'hide'` compares text, or the whole box when it has a background or border", () => {
    // 24px apart: the texts touch, their boxes (2px more per side) overlap
    const at = (x: number, extra: Partial<AnnotationLayout> = {}): AnnotationLayout => ({ x, y: 2.5, text: 'abcd', showarrow: false, ...extra })
    const kept = (list: AnnotationLayout[]) => annotate(list, { ...xy, annotationoverlap: 'hide' }).annotations.map(a => a.i)
    expect([
      kept([at(5), at(5.6)]),
      kept([at(5, { bgcolor: '#fff' }), at(5.6)]),
      kept([at(5), at(5.6, { bordercolor: '#000' })]),
    ]).toEqual([[0, 1], [0], [0]])
  })

  it('anchors, shifts, and picks `auto` anchors by thirds of the paper', () => {
    const at = { text: 'abcd', showarrow: false, x: 5, y: 2.5 } as const
    const paper = { text: 'abcd', showarrow: false, xref: 'paper', yref: 'paper' } as const
    expect(boxes([
      { ...at, xanchor: 'left', yanchor: 'bottom' },
      { ...at, xanchor: 'right', yanchor: 'top' },
      { ...at, xshift: 6, yshift: 10 },
      { ...paper, x: 0, y: 0 },
      { ...paper, x: 1, y: 1 },
      { ...paper, x: 0, y: 1, xanchor: 'center' },
    ])).toEqual([[0, 250, 133], [1, 222, 150], [2, 242, 132], [3, 50, 233], [4, 422, 50], [5, 36, 50]])
  })

  it('draws a line from the box edge to the point, short of it by `standoff`', () => {
    const lines = (a: AnnotationLayout) => annotate([{ x: 5, y: 2.5, text: 'abcd', arrowhead: 0, ...a }]).annotations[0].arrow
    const style = { color: 'var(--pltly-line, #444)', width: 2 }
    expect([
      lines({ ax: 0, ay: -50 }),
      lines({ ax: 0, ay: -50, standoff: 4 }),
      lines({ axref: 'x', ayref: 'y', ax: 5, ay: 5, arrowcolor: 'red', arrowwidth: 1 }),
      // the point is under the box
      lines({ ax: 2, ay: 2 }),
    ]).toEqual([
      { x1: 250, y1: 108, x2: 250, y2: 150, ...style },
      { x1: 250, y1: 108, x2: 250, y2: 146, ...style },
      { x1: 250, y1: 58, x2: 250, y2: 150, color: 'red', width: 1 },
      null,
    ])
  })

  it('`textangle` turns the box about its center', () => {
    const at = { x: 5, y: 2.5, text: 'abcd', arrowhead: 0, textangle: -90 } as const
    const turned = (a: AnnotationLayout) => {
      const [{ x, y, rotate, arrow }] = annotate([{ ...at, ...a }]).annotations
      return { x, y, rotate, tip: arrow && [arrow.x1, arrow.y1].map(Math.round) }
    }
    expect([
      // 28 × 17, so 17 wide and 28 high once turned: that box's bottom is at the point
      turned({ showarrow: false, yanchor: 'bottom' }),
      // with a line, `yanchor` is the unturned box's: its bottom edge, now on the right, is at the line's end
      turned({ ax: 0, ay: -50, yanchor: 'bottom' }),
      // the line starts at the turned box's edge
      turned({ ax: 0, ay: -50 }),
    ]).toEqual([
      { x: 236, y: 128, rotate: { angle: -90, cx: 250, cy: 136 }, tip: null },
      { x: 228, y: 92, rotate: { angle: -90, cx: 241.5, cy: 100 }, tip: [250, 100] },
      { x: 236, y: 92, rotate: { angle: -90, cx: 250, cy: 100 }, tip: [250, 114] },
    ])
    // a numeric string, as plotly reads it (and `@types/plotly.js` types it)
    expect(turned({ showarrow: false, yanchor: 'bottom', textangle: '-90' })).toEqual(turned({ showarrow: false, yanchor: 'bottom' }))
  })

  it('drops annotations outside the ranges, hidden, or without a position', () => {
    const at = { text: 'a', showarrow: false }
    expect(boxes([{ ...at, x: 11, y: 1 }, { ...at, x: 1, y: 1, visible: false }, { ...at, x: 1 }, { ...at, x: 5, y: 2.5 }])).toEqual([[3, 245, 142]])
  })

  it('widens autorange to fit the text, on the axes it refers to', () => {
    const ranges = (list: AnnotationLayout[]) => {
      const s = annotate(list, {})
      return [s.xaxis.range, s.yaxis.range]
    }
    const [x, y] = ranges([])
    expect(ranges([{ xref: 'paper', yref: 'paper', x: 2, y: 2, text: 'abcd', showarrow: false }])).toEqual([x, y])
    // 28px right of x = 10, with 400px for the axis
    const [[x0, x1], y2] = ranges([{ x: 10, y: 1, yref: 'paper', text: 'abcd', showarrow: false, xanchor: 'left' }])
    expect([x0, x1.toFixed(6), y2]).toEqual([0, (10 * 400 / 372).toFixed(6), y])
  })

  it('`hovertext` adds a label beside the box, and captures events by default', () => {
    const at = { x: 5, y: 2.5, text: 'abcd', showarrow: false }
    const { annotations } = annotate([{ ...at, hovertext: 'a<br>bc' }, { ...at, hovertext: 'a', captureevents: false }, { ...at, captureevents: true }])
    expect(annotations.map(a => [a.captureEvents, a.hover && { x: a.hover.x, y: a.hover.y, fill: a.hover.fill, lines: a.hover.text.lines, anchor: a.hover.text.anchor }])).toEqual([
      [true, { x: 263.5, y: 150.5, fill: 'rgb(68, 68, 68)', lines: ['a', 'bc'], anchor: 'start' }],
      [false, { x: 263.5, y: 150.5, fill: 'rgb(68, 68, 68)', lines: ['a'], anchor: 'start' }],
      [true, null],
    ])
  })

  it("`hoverlabel`: the annotation's, then the layout's, field by field; the default background is the box's, opaque", () => {
    const at = { x: 5, y: 2.5, text: 'abcd', showarrow: false, hovertext: 'h' }
    const labels = (list: AnnotationLayout[], hoverlabel?: Layout['hoverlabel']) =>
      annotate(list, { ...xy, hoverlabel }).annotations.map(a => a.hover && [a.hover.fill, a.hover.stroke, a.hover.text.font])
    expect([
      ...labels([
        { ...at, bgcolor: 'rgba(255, 0, 0, 0.5)' },
        { ...at, hoverlabel: { bgcolor: 'rgba(255,255,255,0.95)', font: { color: '#333' } } },
      ]),
      ...labels([{ ...at, hoverlabel: { bordercolor: '#0f0', font: { family: 'x' } } }], { bgcolor: '#000', font: { size: 15 } }),
    ]).toEqual([
      ['rgb(255, 0, 0)', '#fff', { family: 'Arial, sans-serif', size: 13, color: '#fff' }],
      ['rgb(255, 255, 255)', '#444', { family: 'Arial, sans-serif', size: 13, color: '#333' }],
      ['rgb(0, 0, 0)', '#0f0', { family: 'x', size: 15, color: '#0f0' }],
    ])
  })

  it("an `undefined` attribute is unset, as plotly's `coerce` (hbt's UnifiedChart: `font.size`)", () => {
    const at: AnnotationLayout = { x: 5, y: 2.5, text: 'abcd', ax: 20, ay: -20, arrowhead: 0, hovertext: 'h' }
    const unset = annotate([
      { ...at, font: { color: '#f00' } },
      { ...at, hoverlabel: { font: { color: '#0f0' } } },
    ], { ...xy, hoverlabel: { font: { size: 15 } } }).annotations
    const explicit = annotate([
      { ...at, font: { color: '#f00', size: undefined, family: undefined }, xanchor: undefined, yanchor: undefined, bordercolor: undefined, borderpad: undefined, borderwidth: undefined, showarrow: undefined, opacity: undefined, textangle: undefined },
      { ...at, hoverlabel: { font: { color: '#0f0', size: undefined } } },
    ], { ...xy, hoverlabel: { font: { size: 15 } } }).annotations
    expect(explicit).toEqual(unset)
    expect(unset.map(a => [a.text.font.size, a.bg.height, a.hover?.text.font.size])).toEqual([[12, 16, 15], [12, 16, 15]])
  })

  it("draws no line for a head on a transparent arrow, which still pads the autoranges (hbt's UnifiedChart)", () => {
    const hidden = (arrowhead?: number) => {
      const s = scene([{ mode: 'lines', x: [0, 10], y: [0, 5] }], { annotations: [{ x: 5, y: 4.9, ax: 5, ay: 4.9, axref: 'x', ayref: 'y', yanchor: 'top', text: 'a', arrowcolor: 'rgba(0,0,0,0)', arrowhead }] })
      return [s.annotations.map(a => a.arrow), s.yaxis.range]
    }
    const [lines, range] = hidden(0)
    expect(lines).toEqual([{ x1: 250, y1: 63.6, x2: 250, y2: 63.6, color: 'rgba(0,0,0,0)', width: 2 }])
    expect([hidden(), hidden(3)]).toEqual([[[null], range], [[null], range]])
  })

  it('rejects what it cannot draw, naming the annotation', () => {
    const at = { x: 1, y: 1, text: 'a' }
    const error = (a: object) => {
      try { annotate([{ ...at, showarrow: false }, { ...at, ...a } as AnnotationLayout]) } catch (e) { return e instanceof UnsupportedFeatureError ? e.message : e }
    }
    expect([
      {}, { arrowhead: 2 }, { arrowhead: 2, showarrow: false }, { showarrow: false, width: 45 }, { showarrow: false, text: '<i>a</i>' }, { showarrow: false, yref: 'y3' }, { arrowhead: 0, xref: 'paper', axref: 'x' },
      // an arrow that can't be seen can have any head (hbt's UnifiedChart: a zero-length arrow in `rgba(0,0,0,0)`)
      { arrowcolor: 'rgba(0,0,0,0)' }, { arrowhead: 3, arrowcolor: 'transparent' }, { arrowcolor: 'rgba(0,0,0,0.5)' },
    ].map(error)).toEqual([
      'layout.annotations[1].arrowhead (default 1; only 0, a plain line, `showarrow: false`, or a transparent `arrowcolor`)',
      'layout.annotations[1].arrowhead (value 2; only 0, a plain line, `showarrow: false`, or a transparent `arrowcolor`)',
      undefined,
      'layout.annotations[1].width',
      'layout.annotations[1].text (value "<i>a</i>")',
      'layout.annotations[1].yref (value "y3")',
      'layout.annotations[1].axref (differs from xref)',
      undefined,
      undefined,
      'layout.annotations[1].arrowhead (default 1; only 0, a plain line, `showarrow: false`, or a transparent `arrowcolor`)',
    ])
  })
})

describe('bar labels, zorder', () => {
  it('stacked: only the top bar of each stack labels outside', () => {
    const s = scene([
      { type: 'bar', x: [1, 2], y: [5, 5], text: 'a', textposition: 'outside' },
      { type: 'bar', x: [1, 2], y: [5, null], text: 'b', textposition: 'outside' },
    ], { barmode: 'stack' })
    expect(s.bars.map(b => b.texts.map(t => [t.i, t.lines[0], t.position]))).toEqual([
      [[0, 'a', 'inside'], [1, 'a', 'outside']],
      [[0, 'b', 'outside']],
    ])
  })

  it('`cliponaxis: false` on any bar trace hides labels of out-of-range bars on all of them', () => {
    const labels = (cliponaxis: boolean) => scene([
      { type: 'bar', x: [1, 2, 3], y: [5, 12, 5], text: 'a', textposition: 'outside', cliponaxis },
      { type: 'bar', x: [1, 2, 3], y: [12, 5, 5], text: 'b', textposition: 'outside' },
    ], { yaxis: { range: [0, 10] } }).bars.map(b => [b.clipTexts, b.texts.map(t => t.i)])
    expect(labels(false)).toEqual([[false, [0, 2]], [true, [1, 2]]])
    expect(labels(true)).toEqual([[true, [0, 1, 2]], [true, [0, 1, 2]]])
  })

  it("`textfont.shadow`: CSS as given, per bar or point; `'auto'` outlines in the text color's contrast; `'none'` none", () => {
    const outline = (c: string) => `1px 1px 1px ${c}, -1px -1px 1px ${c}, 1px -1px 1px ${c}, -1px 1px 1px ${c}`
    const s = scene([
      { type: 'bar', x: [1, 2, 3], y: [5, 5, 5], text: 'a', textposition: 'inside', textfont: { color: ['#fff', '#000', '#fff'], shadow: ['0 0 2px #000', 'auto', 'none'] } },
      { type: 'scatter', mode: 'text', x: [1, 2], y: [1, 2], text: 'b', textfont: { color: '#fff', shadow: 'auto' } },
    ], {})
    expect([s.bars[0].texts.map(t => t.font.shadow), s.scatters[0].texts.map(t => t.font.shadow)]).toEqual([
      ['0 0 2px #000', outline('#fff'), undefined],
      [outline('#444'), outline('#444')],
    ])
  })

  it('`uniformtext`: one size for the labels of all bar traces', () => {
    // 6px per char at any font size; bars 160px wide, less 2 × 3px
    const sizes = (uniformtext: Layout['uniformtext']) => scene([
      { type: 'bar', x: [1, 2], y: [5, 5], text: ['a'.repeat(44), 'b'.repeat(77)], textposition: 'inside', textangle: 0, textfont: { size: 12 } },
      { type: 'bar', x: [1, 2], y: [5, 5], text: 'c', textposition: 'inside', textfont: { size: 10 } },
    ], { barmode: 'stack', uniformtext }).bars.map(b => b.texts.map(t => [t.i, t.font.size, +(t.font.size * t.scale).toFixed(6)]))
    const shrunk = (n: number, size = 12) => +(size * 154 / (6 * n)).toFixed(6)
    expect(sizes(undefined)).toEqual([[[0, 12, shrunk(44)], [1, 12, shrunk(77)]], [[0, 10, 10], [1, 10, 10]]])
    expect(sizes({ mode: false, minsize: 11 })).toEqual(sizes(undefined))
    expect(sizes({ mode: 'hide', minsize: 5 })).toEqual([[[0, 12, shrunk(44)]], [[0, 10, shrunk(44)], [1, 10, shrunk(44)]]])
    expect(sizes({ mode: 'show', minsize: 5 })).toEqual([[[0, 12, shrunk(44)], [1, 12, shrunk(44)]], [[0, 10, shrunk(44)], [1, 10, shrunk(44)]]])
    expect(sizes({ mode: 'hide' })).toEqual([[[0, 12, shrunk(77)], [1, 12, shrunk(77)]], [[0, 10, shrunk(77)], [1, 10, shrunk(77)]]])
    // fonts start from `minsize`; nothing fits at it but the short labels
    expect(sizes({ mode: 'hide', minsize: 11 })).toEqual([[], [[0, 11, 11], [1, 11, 11]]])
  })

  it("`uniformtext.scope`: one size per plot, per trace, or per label", () => {
    // 6px per char at any font size; bars 160px wide, less 2 × 3px: up to 25 chars fit at 12px
    const sizes = (uniformtext: Layout['uniformtext']) => scene(['a', 'b', 'c'].map((c, k) => ({
      type: 'bar' as const, x: [1, 2], y: [5, 5], text: [[20, 24], [30, 20], [50, 5]][k].map(n => c.repeat(n)), textposition: 'inside' as const, textangle: 0, textfont: { size: 12 },
    })), { barmode: 'stack', height: 600, uniformtext }).bars.map(b => b.texts.map(t => [t.i, +(t.font.size * t.scale).toFixed(6)]))
    const shrunk = (n: number) => +(12 * 154 / (6 * n)).toFixed(6)
    const hide = { mode: 'hide', minsize: 7 } as const
    // 'c' × 50 shrinks to 6.16px: under `minsize`, so it's hidden and counts toward no size
    expect(sizes(hide)).toEqual([[[0, shrunk(30)], [1, shrunk(30)]], [[0, shrunk(30)], [1, shrunk(30)]], [[1, shrunk(30)]]])
    expect(sizes({ ...hide, scope: 'plot' })).toEqual(sizes(hide))
    expect(sizes({ ...hide, scope: 'trace' })).toEqual([[[0, 12], [1, 12]], [[0, shrunk(30)], [1, shrunk(30)]], [[1, 12]]])
    expect(sizes({ ...hide, scope: 'label' })).toEqual([[[0, 12], [1, 12]], [[0, shrunk(30)], [1, 12]], [[1, 12]]])
    // `'show'`: the hidden label drawn at its scope's size (its own: `minsize`)
    expect(sizes({ ...hide, mode: 'show', scope: 'trace' })).toEqual([[[0, 12], [1, 12]], [[0, shrunk(30)], [1, shrunk(30)]], [[0, 12], [1, 12]]])
    expect(sizes({ ...hide, mode: 'show', scope: 'label' })).toEqual([[[0, 12], [1, 12]], [[0, shrunk(30)], [1, 12]], [[0, 7], [1, 12]]])
    // without a `mode`, each label has its own size and none is dropped, whatever the scope
    expect(sizes({ mode: false, minsize: 7, scope: 'trace' })).toEqual([[[0, 12], [1, 12]], [[0, shrunk(30)], [1, 12]], [[0, shrunk(50)], [1, 12]]])
  })

  it('`marksInOrder`: by `zorder`, then bars before scatters', () => {
    const s = scene([
      { x: [1, 2], y: [1, 2] },
      { type: 'bar', x: [1, 2], y: [1, 2], zorder: 1 },
      { type: 'bar', x: [1, 2], y: [1, 2] },
      { x: [1, 2], y: [1, 2], zorder: -1 },
    ])
    expect(marksInOrder(s).map(m => m.trace)).toEqual([3, 2, 0, 1])
  })
})

describe('marks', () => {
  it('`line.shape`: corners between the points, restarting after a gap', () => {
    const segments = (shape: LineShape) => scene([{ mode: 'lines', x: [0, 2, 4, 6], y: [0, 4, null, 4], line: { shape } }], { xaxis: { range: [0, 10] }, yaxis: { range: [0, 10] } })
      .scatters[0].line!.segments.map(s => s.map(([x, y]) => [(x - 50) / 40, (250 - y) / 20].map(v => Number(v.toFixed(3)))))
    const { x, y, width, height } = scene([]).plot
    expect([x, y, width, height]).toEqual([50, 50, 400, 200])
    expect((['linear', 'hv', 'vh', 'hvh', 'vhv'] as const).map(segments)).toEqual([
      [[[0, 0], [2, 4]], [[6, 4]]],
      [[[0, 0], [2, 0], [2, 4]], [[6, 4]]],
      [[[0, 0], [0, 4], [2, 4]], [[6, 4]]],
      [[[0, 0], [1, 0], [1, 4], [2, 4]], [[6, 4]]],
      [[[0, 0], [0, 2], [2, 2], [2, 4]], [[6, 4]]],
    ])
  })

  it('`barnorm`: shares of the sum at each x', () => {
    const shares = (barmode: 'stack' | 'relative' | 'group' | 'overlay', barnorm: 'percent' | 'fraction') => {
      const s = scene([{ type: 'bar', x: [1, 2], y: [1, 30] }, { type: 'bar', x: [1, 2], y: [3, null] }], { barmode, barnorm })
      const px = (v: number) => Number(((s.yaxis.range[1] - s.yaxis.range[0]) * v / s.plot.height).toFixed(2))
      return { range: s.yaxis.range.map(v => Number(v.toFixed(2))), bars: s.bars.map(b => b.rects.map(r => [px(s.plot.y + s.plot.height - r.y - r.height), px(r.height)])) }
    }
    expect(shares('stack', 'percent')).toEqual({ range: [0, 100], bars: [[[0, 25], [0, 100]], [[25, 75]]] })
    expect(shares('stack', 'fraction')).toEqual({ range: [0, 1], bars: [[[0, 0.25], [0, 1]], [[0.25, 0.75]]] })
    // padded like bars: only a stack is known to end at the total
    expect(shares('relative', 'fraction').range).toEqual([0, 1.05])
    expect(shares('group', 'percent')).toEqual({ range: [0, 105.26], bars: [[[0, 25], [0, 100]], [[0, 75]]] })
    // as in plotly
    expect(shares('overlay', 'percent').bars).toEqual([[[0, 1], [0, 30]], [[0, 3]]])
  })
})

describe('bars: base, offset groups, marker opacity', () => {
  // x 0..3 over 400px, y 0..10 over 200px: rects back in data units
  const axes: Layout = { xaxis: { range: [0, 3] }, yaxis: { range: [0, 10] } }
  const r3 = (v: number) => Number(v.toFixed(3))
  const spans = (s: Scene) => s.bars.map(b => b.rects.map(r => [r.x, r.x + r.width].map(v => r3((v - 50) * 3 / 400)).concat([r.y + r.height, r.y].map(v => r3((250 - v) / 20)))))
  const bar = (y: number[], extra: Partial<Trace> = {}): Trace => ({ type: 'bar', x: [1, 2], y, ...extra } as Trace)
  // crashes' homicides chart: two slots, the second holding a bar and an estimate stacked on it via `base`
  const slots = [bar([4, 2], { offsetgroup: 'a' }), bar([3, 1], { offsetgroup: 'b' }), bar([1, 1], { offsetgroup: 'b', base: [3, 1] })]

  it('`offsetgroup`: one slot per group, shared by its traces; `base` lifts a bar', () => {
    expect(spans(scene(slots, axes))).toEqual([
      [[0.6, 1, 0, 4], [1.6, 2, 0, 2]],
      [[1, 1.4, 0, 3], [2, 2.4, 0, 1]],
      [[1, 1.4, 3, 4], [2, 2.4, 1, 2]],
    ])
  })

  it("hidden traces keep their slots, as in plotly (`visible: false` ones don't)", () => {
    const hidden = (visible: 'legendonly' | false) => spans(scene([{ ...slots[0], visible }, ...slots.slice(1)], axes))
    expect(hidden('legendonly')).toEqual([[[1, 1.4, 0, 3], [2, 2.4, 0, 1]], [[1, 1.4, 3, 4], [2, 2.4, 1, 2]]])
    expect(hidden(false)).toEqual([[[0.6, 1.4, 0, 3], [1.6, 2.4, 0, 1]], [[0.6, 1.4, 3, 4], [1.6, 2.4, 1, 2]]])
  })

  it('`alignmentgroup`: offset groups count within it', () => {
    expect(spans(scene([bar([4, 2], { offsetgroup: 'a', alignmentgroup: 'l' }), bar([3, 1], { offsetgroup: 'b', alignmentgroup: 'r' })], axes)))
      .toEqual([[[0.6, 1.4, 0, 4], [1.6, 2.4, 0, 2]], [[0.6, 1.4, 0, 3], [1.6, 2.4, 0, 1]]])
  })

  it("stack: offset groups stack apart; a trace with a `base` isn't stacked", () => {
    expect(spans(scene([bar([1, 1], { offsetgroup: 'a' }), bar([2, 2], { offsetgroup: 'b' }), bar([3, 3], { offsetgroup: 'a' }), bar([1, 1], { base: 8 })], { ...axes, barmode: 'stack' })))
      // three groups: 'a', 'b', and the last trace's (in modes but 'group', traces without one share `''`)
      .toEqual([
        [[0.6, 0.867, 0, 1], [1.6, 1.867, 0, 1]],
        [[0.867, 1.133, 0, 2], [1.867, 2.133, 0, 2]],
        [[0.6, 0.867, 1, 4], [1.6, 1.867, 1, 4]],
        [[1.133, 1.4, 8, 9], [2.133, 2.4, 8, 9]],
      ])
  })

  it('autorange: a `base` bar reaches down to its base, not zero', () => {
    expect(scene([{ type: 'bar', x: [1], y: [5], base: 10 }]).yaxis.range.map(r3)).toEqual([9.722, 15.278])
  })

  it("`base` on a category or date value axis: plotly ignores it on categories; dates aren't supported", () => {
    const error = (data: Trace[]) => {
      try { return spans(scene(data, { xaxis: { range: [0, 3] } })).length } catch (e) { return e instanceof UnsupportedFeatureError ? e.attribute : e }
    }
    expect(error([{ type: 'bar', x: [1], y: ['a'], base: 1 }])).toBe(1)
    expect(error([{ type: 'bar', x: [1], y: ['2024-01-01'], base: '2023-01-01' }])).toBe('bar.base')
  })

  it('`marker.opacity`: per bar, or for all; past the end of an array, opaque', () => {
    const opacities = (opacity?: number | number[]) => scene([{ type: 'bar', x: [1, 2, 3], y: [1, 2, 3], marker: { opacity } }]).bars[0].rects.map(r => r.opacity)
    expect([opacities(), opacities(0.5), opacities([0.3, 0.6])]).toEqual([[1, 1, 1], [0.5, 0.5, 0.5], [0.3, 0.6, 1]])
  })
})

describe('bars: `crispEdges` (plotly bar/style.ts)', () => {
  const bar = (y: number[], extra: Partial<Trace> = {}): Trace => ({ type: 'bar', x: [1, 2], y, ...extra } as Trace)
  const crisp = (data: Trace[], layout: Layout = {}) => scene(data, layout).bars.map(b => b.crisp)
  const outlined = { marker: { line: { width: 1, color: '#fff' } } }

  it('stacked: when more than one trace is drawn, outlined or not', () => {
    expect(crisp([bar([1, 2], outlined), bar([3, 4], outlined)], { barmode: 'stack' })).toEqual([true, true])
    expect(crisp([bar([1, 2])], { barmode: 'stack' })).toEqual([false])
    // a hidden trace isn't drawn, so doesn't count
    expect(crisp([bar([1, 2]), bar([3, 4], { visible: 'legendonly' })], { barmode: 'stack' })).toEqual([false])
    expect(crisp([bar([1, 2]), bar([3, 4])], { barmode: 'relative' })).toEqual([false, false])
  })

  it('gapless: when the trace has no outline', () => {
    expect(crisp([bar([1, 2]), bar([3, 4], outlined)], { bargap: 0 })).toEqual([true, false])
    expect(crisp([bar([1, 2])], { bargap: 0, bargroupgap: 0.1 })).toEqual([false])
    expect(crisp([bar([1, 2]), bar([3, 4])])).toEqual([false, false])
  })

  it('on the trace group', () => {
    const svg = sceneToSvg(scene([bar([1, 2]), bar([3, 4])], { barmode: 'stack' }))
    expect([...svg.matchAll(/<g[^>]*class="pltly-bars"[^>]*>/g)].map(m => /shape-rendering="(\w+)"/.exec(m[0])?.[1])).toEqual(['crispEdges', 'crispEdges'])
    const grouped = sceneToSvg(scene([bar([1, 2]), bar([3, 4])]))
    expect([...grouped.matchAll(/<g[^>]*class="pltly-bars"[^>]*>/g)].map(m => /shape-rendering="(\w+)"/.exec(m[0])?.[1])).toEqual([undefined, undefined])
  })
})

describe('unsupported attributes', () => {
  const bad: Trace[] = [{ type: 'bar', x: [1], y: [1], marker: { cornerradius: 4 } } as Trace]

  it('throw, naming the attribute', () => {
    expect([
      msg(() => scene(bad)),
      msg(() => scene([{ type: 'scatter', x: [1], y: [1], line: { shape: 'spline' } } as unknown as Trace])),
      msg(() => scene([{ type: 'bar', x: [1], y: [1] }], { xaxis: { type: 'log' } })),
      msg(() => scene([{ type: 'contour' } as unknown as Trace])),
      msg(() => scene([{ x: [1], y: [1] }], { showlegend: true, legend: { title: { text: 'T' } } as unknown as Layout['legend'] })),
      msg(() => scene([{ x: ['a'], y: [1] }], { xaxis: { categoryorder: 'category ascending' } as unknown as Layout['xaxis'] })),
      msg(() => scene([{ x: [1], y: [1] }], { title: { text: 'T', automargin: true } as unknown as Layout['title'] })),
      msg(() => scene([{ x: [1], y: [1] }], { title: { text: '<i>T</i>' } })),
    ]).toEqual([
      'UnsupportedFeatureError: bar.marker.cornerradius',
      'UnsupportedFeatureError: scatter.line.shape (value "spline")',
      'UnsupportedFeatureError: bar (on a log position axis)',
      'UnsupportedFeatureError: contour (trace type)',
      'UnsupportedFeatureError: layout.legend.title',
      'UnsupportedFeatureError: layout.xaxis.categoryorder (value "category ascending")',
      'UnsupportedFeatureError: layout.title.automargin (value true)',
      'UnsupportedFeatureError: layout.title.text (value "<i>T</i>")',
    ])
    expect(() => scene(bad)).toThrow(UnsupportedFeatureError)
  })

  it('warn instead with `strict: false`', () => {
    const warnings: string[] = []
    const s = layoutScene(bad, LAYOUT, { width: 500, height: 300, strict: false, warn: w => warnings.push(w), measureText })
    expect(warnings).toEqual(['pltly/svg: ignoring unsupported bar.marker.cornerradius'])
    expect(s.bars[0].rects.length).toBe(1)
  })
})

describe('scattergl', () => {
  // the plot area spans x 50–450, y 50–250 (`LAYOUT`): 100px per x unit, 50px per y unit
  const sq: Layout = { xaxis: { range: [0, 4] }, yaxis: { range: [0, 4] }, hovermode: false }

  it('a stepped line crosses a connected gap straight, its points repeated (plotly WebGL); a scatter steps across', () => {
    const t = { mode: 'lines', x: [0, 1, 2, 3], y: [0, 1, null, 3], line: { shape: 'hv' }, connectgaps: true } satisfies Partial<ScatterTrace>
    const segments = (type: 'scatter' | 'scattergl') => scene([{ ...t, type } as Trace], sq).scatters[0].line!.segments
    expect(segments('scattergl')).toEqual([[[50, 250], [150, 250], [150, 200], [150, 200], [150, 200], [150, 200], [350, 100]]])
    expect(segments('scatter')).toEqual([[[50, 250], [150, 250], [150, 200], [350, 200], [350, 100]]])
  })

  it("markers' size is a diameter `sizeref` scales, single or per point, and `sizemin` bounds; dashes scale with the width", () => {
    const glMark = (t: Partial<ScatterTrace>) => {
      const m = scene([{ type: 'scattergl', x: [1, 2], y: [1, 2], ...t } as Trace], sq).scatters[0]
      return { gl: m.gl, r: m.markers && [m.markers.r, ...m.markers.points.map(p => p.r)], line: m.markers?.line.width, dash: m.line?.dasharray }
    }
    expect([
      glMark({ mode: 'markers', marker: { size: 10, sizeref: 2, line: { width: 2 } } }),
      glMark({ mode: 'markers', marker: { size: [8, 40], sizeref: 2, sizemin: 6 } }),
      glMark({ mode: 'lines', line: { dash: 'dot', width: 2 } }),
    ]).toEqual([
      // (a single size's outline is scaled too)
      { gl: true, r: [2.5, undefined, undefined], line: 1, dash: undefined },
      // (per point: the outline defaults to 1, unscaled)
      { gl: true, r: [0, 3, 10], line: 1, dash: undefined },
      { gl: true, r: null, line: undefined, dash: '2,2' },
    ])
  })

  it('from 1e5 points, markers pad the autorange by their diameter (plotly WebGL), not `calcMarkerSize`', () => {
    const xRange = (n: number) => scene([{ type: 'scattergl', mode: 'markers', x: Array.from({ length: n }, (_, i) => i), y: Array.from({ length: n }, () => 1), marker: { size: 40 } }]).xaxis.range
    const pad = (n: number) => {
      const [lo, hi] = xRange(n)
      // px over the plot's 400: hi - lo = (n - 1) · 400 / (400 - 2 · pad)
      return Math.round(200 - 200 * (n - 1) / (hi - lo))
    }
    // (each plus `padded`'s 5% of the axis, 20px)
    expect([pad(99_999), pad(100_000)]).toEqual([45, 60])
  })
})

describe('modules (`pltly/svg/modules`)', () => {
  const H: Trace = { type: 'histogram', x: [1, 2, 2, 3] }
  const HM: Trace = { type: 'heatmap', z: [[1, 2], [3, 4]] }
  const GL: Trace = { type: 'scattergl', mode: 'markers', x: [1, 2], y: [2, 1] }
  const IMG: Layout = { images: [{ source: 'a.png', xref: 'paper', yref: 'paper', x: 0, y: 1, sizex: 0.2, sizey: 0.2 }] }
  const ANCHOR: Layout = { yaxis: { scaleanchor: 'x' } }
  const LINE: Trace = { mode: 'lines', x: [0, 10], y: [0, 1] }
  const cases: [string, Trace[], Layout][] = [
    ['histogram', [H], {}], ['heatmap', [HM], {}], ['scattergl', [GL], {}], ['images', [LINE], IMG], ['scaleanchor', [LINE], ANCHOR],
  ]

  it('a figure that needs one it wasn\'t given throws, naming the import', () => {
    expect(cases.map(([, data, layout]) => msg(() => scene(data, layout, { modules: [] })))).toEqual([
      "UnsupportedFeatureError: histogram traces (needs `histogram` from 'pltly/svg/modules', in `modules`)",
      "UnsupportedFeatureError: heatmap traces (needs `heatmap` from 'pltly/svg/modules', in `modules`)",
      "UnsupportedFeatureError: scattergl traces (needs `scattergl` from 'pltly/svg/modules', in `modules`)",
      "UnsupportedFeatureError: layout.images (needs `images` from 'pltly/svg/modules', in `modules`)",
      "UnsupportedFeatureError: scaleanchor (needs `scaleanchor` from 'pltly/svg/modules', in `modules`)",
    ])
  })

  it('each needs only its own; hidden traces need none', () => {
    expect(cases.map(([name, data, layout]) => msg(() => scene(data, layout, { modules: modules.filter(m => m.name === name) })))).toEqual(cases.map(() => 'no error'))
    expect(msg(() => scene([{ ...H, visible: false }, { ...HM, visible: false }, { ...GL, visible: false }], {}, { modules: [] }))).toBe('no error')
  })

  it('`strict: false`: a warning, and it\'s left out; `scattergl` is drawn as SVG', () => {
    const warnings: string[] = []
    const lenient = (data: Trace[], layout: Layout) => scene(data, layout, { modules: [], strict: false, warn: w => warnings.push(w) })
    const drawn = (s: Scene) => ({ bars: s.bars.length, heatmaps: s.heatmaps.length, gl: s.scatters.map(m => !!m.gl), markers: s.scatters.map(m => m.markers?.points.length ?? 0), images: s.images.above.length + s.images.belowAxes.length + s.images.belowPaper.length })
    expect(cases.map(([, data, layout]) => drawn(lenient(data, layout)))).toEqual([
      { bars: 0, heatmaps: 0, gl: [], markers: [], images: 0 },
      { bars: 0, heatmaps: 0, gl: [], markers: [], images: 0 },
      { bars: 0, heatmaps: 0, gl: [false], markers: [2], images: 0 },
      { bars: 0, heatmaps: 0, gl: [false], markers: [0], images: 0 },
      { bars: 0, heatmaps: 0, gl: [false], markers: [0], images: 0 },
    ])
    expect(warnings).toEqual(cases.map(([name]) => `pltly/svg: ignoring unsupported ${name === 'images' ? 'layout.images' : name === 'scaleanchor' ? 'scaleanchor' : `${name} traces`} (needs \`${name}\` from 'pltly/svg/modules', in \`modules\`)`))
    // with the module, the same figures draw them
    expect(cases.map(([, data, layout]) => drawn(scene(data, layout)))).toEqual([
      { bars: 1, heatmaps: 0, gl: [], markers: [], images: 0 },
      { bars: 0, heatmaps: 1, gl: [], markers: [], images: 0 },
      { bars: 0, heatmaps: 0, gl: [true], markers: [2], images: 0 },
      { bars: 0, heatmaps: 0, gl: [false], markers: [0], images: 1 },
      { bars: 0, heatmaps: 0, gl: [false], markers: [0], images: 0 },
    ])
    // `scaleanchor`: y widens to x's scale (40px a unit, over 200px), or just autoranges
    const ranges = (s: Scene) => [s.xaxis.range, s.yaxis!.range]
    expect([ranges(scene([LINE], ANCHOR)), ranges(lenient([LINE], ANCHOR))]).toEqual([[[0, 10], [-2, 3]], [[0, 10], [-0.05555555555555556, 1.0555555555555556]]])
  })
})

describe("`tickmode: 'sync'`: y2's ticks where y's are (and `syncround`: round values there)", () => {
  // crashes' deaths (bars) and population (a line on y2), both from zero
  const data: Trace[] = [
    { type: 'bar', x: [1, 2, 3], y: [590, 697, 620] },
    { type: 'scatter', mode: 'lines', x: [1, 2, 3], y: [8.71e6, 8.9e6, 9.25e6], yaxis: 'y2' },
  ]
  const y2Of = (y2: Y2AxisLayout, layout: Layout = {}) => {
    const s = scene(data, { yaxis: { rangemode: 'tozero' }, yaxis2: { overlaying: 'y', side: 'right', rangemode: 'tozero', ...y2 }, ...layout })
    const Y2 = s.yaxis2!
    const pos = (a: typeof Y2) => a.ticks.map(t => t.pos)
    return { labels: Y2.ticks.map(t => t.text), atYs: JSON.stringify(pos(Y2)) === JSON.stringify(pos(s.yaxis)), range: Y2.range.map(Math.round), grid: Y2.grid !== null }
  }
  it("y's positions, labeled with y2's values there; no grid of its own; `syncround` stretches the range until they're round", () => {
    expect([
      y2Of({}),
      y2Of({ tickmode: 'sync' }),
      // (`dtick` / `tick0` are ignored, as in plotly)
      y2Of({ tickmode: 'sync', dtick: 1e6, tick0: 5e5 }),
      // 9.25M (its data: autorange's 5% padding doesn't count) over y's 3.67 intervals of 200 needs a 2.52M step → 5M;
      // the zeros line up
      y2Of({ tickmode: 'sync', syncround: true }),
      // no zero in y2's range: steps of 200k, centered on the data
      y2Of({ tickmode: 'sync', syncround: true, rangemode: 'normal' }),
      // (only an autorange stretches)
      y2Of({ tickmode: 'sync', syncround: true, range: [0, 1e7] }),
    ]).toEqual([
      { labels: ['0', '2M', '4M', '6M', '8M'], atYs: false, range: [0, 9736842], grid: true },
      { labels: ['0', '2.65M', '5.31M', '7.96M'], atYs: true, range: [0, 9736842], grid: false },
      { labels: ['0', '2.65M', '5.31M', '7.96M'], atYs: true, range: [0, 9736842], grid: false },
      { labels: ['0', '5M', '10M', '15M'], atYs: true, range: [0, 18342105], grid: false },
      { labels: ['8.6M', '8.8M', '9M', '9.2M'], atYs: true, range: [8600000, 9333684], grid: false },
      { labels: ['0', '2.73M', '5.45M', '8.18M'], atYs: true, range: [0, 10000000], grid: false },
    ])
  })
  it("`'sync'` on an axis that overlays none is `'auto'`", () => {
    const yTicks = (layout: Layout) => scene(data.slice(0, 1), layout).yaxis.ticks.map(t => [t.text, t.pos])
    expect(yTicks({ yaxis: { tickmode: 'sync' } })).toEqual(yTicks({}))
    expect(y2Of({ tickmode: 'sync', overlaying: false, domain: [0.6, 1] }, { yaxis: { domain: [0, 0.4] } })).toEqual(
      { ...y2Of({ overlaying: false, domain: [0.6, 1] }, { yaxis: { domain: [0, 0.4] } }), grid: true },
    )
  })
})

describe('`line.segments` (pltly): one trace, restyled from each `x` on', () => {
  // plot area x 50–450 (x 0–4, 100px each), y 50–250 (y 1–0)
  const zigzag = (line: ScatterTrace['line'], extra: Partial<ScatterTrace> = {}, layout: Layout = {}) => scene(
    [{ type: 'scatter', mode: 'lines', x: [0, 1, 2, 3, 4], y: [0, 1, 0, 1, 0], line: { color: '#00f', ...line }, ...extra }],
    { xaxis: { range: [0, 4] }, yaxis: { range: [0, 1] }, ...layout },
  )
  const runs = (s: Scene) => s.scatters[0].line!.runs!.map(({ color, width, dasharray, segments }) => [color, width, dasharray, segments])
  it('cuts the line at each `x`, at a point on it there, into runs in the line\'s style and then each segment\'s', () => {
    expect(runs(zigzag({ segments: [{ x: 1.5, color: 'red', dash: 'dot' }] }))).toEqual([
      ['#00f', 2, '', [[[50, 250], [150, 50], [200, 150]]]],
      ['red', 2, '3px,3px', [[[200, 150], [250, 250], [350, 50], [450, 250]]]],
    ])
    // in `x` order whatever the input's; unset is the line's own (not the segment before's); a point at an `x` starts it
    expect(runs(zigzag({ segments: [{ x: 3, width: 4 }, { x: 1.5, color: 'red' }] }))).toEqual([
      ['#00f', 2, '', [[[50, 250], [150, 50], [200, 150]]]],
      ['red', 2, '', [[[200, 150], [250, 250], [350, 50]]]],
      ['#00f', 4, '', [[[350, 50], [450, 250]]]],
    ])
    // a reversed axis: still from `x` on, which is leftward
    expect(runs(zigzag({ segments: [{ x: 1.5, color: 'red' }] }, {}, { xaxis: { range: [4, 0] } }))).toEqual([
      ['#00f', 2, '', [[[450, 250], [350, 50], [300, 150]]]],
      ['red', 2, '', [[[300, 150], [250, 250], [150, 50], [50, 250]]]],
    ])
    // each run keeps the gaps
    expect(runs(zigzag({ segments: [{ x: 2.5, color: 'red' }] }, { y: [0, 1, null, 1, 0] }))).toEqual([
      ['#00f', 2, '', [[[50, 250], [150, 50]]]],
      ['red', 2, '', [[[350, 50], [450, 250]]]],
    ])
  })
  it('a date axis: `x` as a date string', () => {
    const s = scene(
      [{ type: 'scatter', mode: 'lines', x: ['2025-12-28', '2025-12-31', '2026-01-03'], y: [1, 2, 3], line: { segments: [{ x: '2026-01-01', color: 'red' }] } }],
      { xaxis: { range: ['2025-12-28', '2026-01-03'] }, yaxis: { range: [1, 3] } },
    )
    // Jan 1 is 4 of the range's 6 days in: 50 + 400 × 4 / 6
    expect(s.scatters[0].line!.runs!.map(r => r.segments.map(seg => seg.map(([x]) => x)))).toEqual([[[50, 250, 316.67]], [[316.67, 450]]])
  })
  it('markers and hover take the segment\'s color, unless the markers have their own; the legend keeps the line\'s', () => {
    const colors = (extra: Partial<ScatterTrace>) => {
      const s = zigzag({ segments: [{ x: 1.5, color: 'red' }] }, { mode: 'lines+markers', ...extra }, { showlegend: true })
      const t = s.hover.traces[0]
      return {
        markers: s.scatters[0].markers!.points.map(p => p.color ?? null),
        hover: t.kind === 'scatter' ? t.color : null,
        legend: s.legend!.items.map(i => i.line?.color),
      }
    }
    expect(colors({})).toEqual({ markers: [null, null, 'red', 'red', 'red'], hover: ['#00f', '#00f', 'red', 'red', 'red'], legend: ['#00f'] })
    expect(colors({ marker: { color: '#0a0' } })).toEqual({ markers: [null, null, null, null, null], hover: '#0a0', legend: ['#00f'] })
  })
  it('reports a segment without `x`, a bad attribute, and segments on a stacked trace', () => {
    expect([
      msg(() => zigzag({ segments: [{ color: 'red' } as never] })),
      msg(() => zigzag({ segments: [{ x: 1, dash: 'wavy' as never }] })),
      msg(() => zigzag({ segments: [{ x: 1, color: 'red' }] }, { stackgroup: 'a' })),
    ]).toEqual([
      'UnsupportedFeatureError: scatter.line.segments[0].x (required)',
      'UnsupportedFeatureError: scatter.line.segments[0].dash (value "wavy")',
      'UnsupportedFeatureError: scatter.line.segments (with `stackgroup`)',
    ])
  })
})

describe('`bartextpriority` (pltly): bar labels in `annotationoverlap: \'hide\'`', () => {
  // two stacks, each label at its segment's top; a wide annotation across the top ones
  const stacks = (layout: Layout) => {
    const s = scene([
      { type: 'bar', x: ['a', 'b'], y: [10, 10], text: ['a0', 'b0'], textposition: 'inside' },
      { type: 'bar', x: ['a', 'b'], y: [10, 10], text: ['a1', 'b1'], textposition: 'inside' },
    ], {
      barmode: 'stack',
      yaxis: { range: [0, 20] },
      annotations: [{ x: 'a', y: 19, text: 'X'.repeat(64), showarrow: false, priority: 0 }],
      ...layout,
    })
    return { labels: s.bars.map(b => b.texts.map(t => t.lines[0])), annotations: s.annotations.length }
  }
  it('labels give way to annotations of higher priority, and the reverse; unset, neither hides the other', () => {
    expect([
      stacks({ annotationoverlap: 'hide' }),
      stacks({ annotationoverlap: 'hide', bartextpriority: -1 }),
      stacks({ annotationoverlap: 'hide', bartextpriority: 1 }),
      // (ties go to annotations)
      stacks({ annotationoverlap: 'hide', bartextpriority: 0 }),
      stacks({ annotationoverlap: 'show', bartextpriority: -1 }),
    ]).toEqual([
      { labels: [['a0', 'b0'], ['a1', 'b1']], annotations: 1 },
      { labels: [['a0', 'b0'], []], annotations: 1 },
      { labels: [['a0', 'b0'], ['a1', 'b1']], annotations: 0 },
      { labels: [['a0', 'b0'], []], annotations: 1 },
      { labels: [['a0', 'b0'], ['a1', 'b1']], annotations: 1 },
    ])
  })
  it('labels give way to each other too: the later trace\'s stays, as it\'s drawn over the earlier\'s', () => {
    const grouped = (layout: Layout) => scene([
      { type: 'bar', x: ['a'], y: [10], text: ['first label, long'], textposition: 'outside', constraintext: 'none' },
      { type: 'bar', x: ['a'], y: [10], text: ['second label, long'], textposition: 'outside', constraintext: 'none' },
    ], { barmode: 'group', bargap: 0.9, yaxis: { range: [0, 20] }, ...layout }).bars.map(b => b.texts.map(t => t.lines[0]))
    expect([grouped({ annotationoverlap: 'hide' }), grouped({ annotationoverlap: 'hide', bartextpriority: 0 })]).toEqual([
      [['first label, long'], ['second label, long']],
      [[], ['second label, long']],
    ])
  })
  it('`bartextminsize`: a label shrinks before it gives way', () => {
    // two bars 10px wide side by side, labels turned (13px across, ascent + descent), so they overlap by 3px; the
    // first fits at 7px across: 10.5px (in 0.5px steps)
    const turned = (layout: Layout) => scene([0, 1].map((k): Trace => ({
      type: 'bar', x: ['a'], y: [10], text: [`label ${k}`], textposition: 'outside', textangle: -90, constraintext: 'none', textfont: { size: 20 },
    })), { barmode: 'group', bargap: 0.95, yaxis: { range: [0, 20] }, annotationoverlap: 'hide', bartextpriority: 0, ...layout })
      .bars.map(b => b.texts.map(t => [t.lines[0], round(t.scale * t.font.size * 100) / 100]))
    expect([turned({}), turned({ bartextminsize: 11 }), turned({ bartextminsize: 10 }), turned({ bartextminsize: 20 })]).toEqual([
      [[], [['label 1', 20]]],
      [[], [['label 1', 20]]],
      [[['label 0', 10.5]], [['label 1', 20]]],
      [[], [['label 1', 20]]],
    ])
  })
  it('`bartextminsize`: a shrunk label keeps its place at its bar\'s end', () => {
    const turned = (layout: Layout) => scene([0, 1].map((k): Trace => ({
      type: 'bar', x: ['a'], y: [10], text: [`label ${k}`], textposition: 'outside', textangle: -90, constraintext: 'none', textfont: { size: 20 },
    })), { barmode: 'group', bargap: 0.95, yaxis: { range: [0, 20] }, annotationoverlap: 'hide', bartextpriority: 0, ...layout }).bars[0]
    const plain = turned({ annotationoverlap: 'show' })
    const shrunk = turned({ bartextminsize: 10 })
    // (the label's bottom, at its bar's top, stays put; it's centered on its bar either way)
    const box = (t: BarText) => barTextBox(t)
    expect([round(box(shrunk.texts[0]).bottom * 100) / 100, (box(shrunk.texts[0]).left + box(shrunk.texts[0]).right) / 2])
      .toEqual([round(box(plain.texts[0]).bottom * 100) / 100, (box(plain.texts[0]).left + box(plain.texts[0]).right) / 2])
  })
})

describe("`constraintextto: 'position'` (pltly): a by-month plot's active year's labels (path's)", () => {
  /** 0.6em a character, so sizes matter; lines 1.2em */
  const sized: MeasureText = (text, font) => ({ width: text.length * font.size * 0.6, height: font.size * 1.2, ascent: font.size * 0.9, descent: font.size * 0.3 })
  /** 15 years' bars by month; year `active`'s labeled ("328k"; June's "1234k"), narrowed, as path's `activeStyle` has it */
  const byMonth = (width: number, active: number, to?: 'position') => {
    const data = Array.from({ length: 15 }, (_, k): Trace => ({
      type: 'bar',
      x: Array.from({ length: 12 }, (_, m) => m + 1),
      y: Array.from({ length: 12 }, (_, m) => m === 5 ? 1_234_000 : 300_000 + 1000 * m),
      ...k === active && { width: 0.25, textposition: 'outside', textfont: { size: 14 }, constraintextto: to, text: Array.from({ length: 12 }, (_, m) => m === 5 ? '1234k' : '300k') },
    }))
    const s = scene(data, { width, margin: { l: 36, r: 16, t: 30, b: 30 }, barmode: 'group', uniformtext: { mode: 'show', scope: 'trace' } }, { width, measureText: sized })
    const { x, width: w } = s.plot
    const boxes = s.bars[active].texts.map(barTextBox)
    const r2 = (v: number) => Math.round(v * 100) / 100
    return {
      slot: r2(w / 12),
      sizes: [...new Set(s.bars[active].texts.map(t => r2(t.scale * t.font.size)))],
      widths: [...new Set(boxes.map(b => r2(b.right - b.left)))].sort((a, b) => a - b),
      // the ends' space to the plot's edges, and the narrowest gap between neighbors
      ends: [r2(boxes[0].left - x), r2(x + w - boxes[11].right)],
      gap: r2(Math.min(...boxes.slice(1).map((b, i) => b.left - boxes[i].right))),
    }
  }

  it("a phone: shrunk to a month's width less 3px, all to June's size; the first year's shift right, so Jan's is in the plot", () => {
    // 30px a month; "300k" is 4 × 8.4 = 33.6px at 14px, "1234k" 42px: 27/42 of 14px is 9px. The first year's bars are
    // 11.2px left of their months' middles: Jan's label, from 29px, is 7px past the plot's start (36), so all move 7px
    expect([byMonth(412, 0), byMonth(412, 0, 'position')]).toEqual([
      // plotly's: shrunk to the bar (7.5px)
      { slot: 30, sizes: [2.5], widths: [6, 7.5], ends: [0.8, 23.2], gap: 23.25 },
      { slot: 30, sizes: [9], widths: [21.6, 27], ends: [0, 8.4], gap: 5.7 },
    ])
  })

  it("the last year's shift left", () => {
    expect(byMonth(412, 14, 'position')).toEqual({ slot: 30, sizes: [9], widths: [21.6, 27], ends: [8.4, 0], gap: 5.7 })
  })

  it("`groupmeans`: a label its month's line would run through lifts 4px over it (half the underlay's 6px, and 1)", () => {
    // 5px a unit; each month's mean is 20 (y = 150). "18": its bar's top at 160, its label from 157 up: lifts. "30":
    // from 97 up, clear. "20": from 147 up, 3px over the line: lifts
    const s = scene(['18', '30', '20'].map((_, k): Trace => ({
      type: 'bar', x: [0, 1, 2], y: [[18, 30, 20], [20, 10, 20], [22, 20, 20]][k],
      ...k === 0 && { text: ['18', '30', '20'], textposition: 'outside' },
    })), { barmode: 'group', yaxis: { range: [0, 40] }, groupmeans: {} }, { measureText: sized })
    const lineY = s.plot.y + 100
    expect(s.bars[0].texts.map(t => Math.round((barTextBox(t).bottom - lineY) * 100) / 100)).toEqual([-4, -53, -4])
  })

  it('a desktop: full size, where 14px fits', () => {
    expect(byMonth(1280, 0, 'position')).toEqual({ slot: 102.33, sizes: [14], widths: [33.6, 42], ends: [0, 68.73], gap: 64.53 })
  })
})
