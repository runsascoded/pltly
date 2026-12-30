import { describe, it, expect } from 'vitest'
import { showsLegend, type LegendEntry, type LegendItemSize, type LegendScene, type MeasureText } from './legend'
import { strip } from './modules'
import { stripBent, stripTiers, type StripSlot } from './strip'
import { autoMargins } from './margins'
import { layoutScene, type LayoutSceneOpts, type Scene } from './scene'
import { UnsupportedFeatureError, type Layout, type Trace } from './schema'

/** Deterministic stub: every character is half an em wide. */
const { floor, max, min } = Math

const measureText: MeasureText = (text, font) => ({ width: text.length * font.size / 2, height: font.size })
const scene = (data: Trace[], layout: Layout, opts: Partial<LayoutSceneOpts> = {}) => layoutScene(data, { width: 500, height: 300, ...layout }, { width: 500, height: 300, measureText, modules: [strip], ...opts })
const line = (name: string, extra: Partial<Trace> = {}): Trace => ({ type: 'scatter', mode: 'lines', name, x: [0, 1], y: [0, 1], ...extra } as Trace)

const r2 = (v: number) => Math.round(v * 100) / 100

/** Item order + positions, for compact assertions. */
const items = (legend: LegendScene | null) => legend!.items.map(i => [i.name, i.x, i.y])

describe('showsLegend (plotly legend defaults)', () => {
  it('shows with ≥2 legend traces, or one explicit `showlegend: true`; never with `legend.visible: false`', () => {
    expect([
      showsLegend([line('a')], {}),
      showsLegend([line('a'), line('b')], {}),
      showsLegend([line('a'), line('b', { showlegend: false })], {}),
      showsLegend([line('a'), line('b', { visible: false })], {}),
      showsLegend([line('a'), line('b', { visible: 'legendonly' })], {}),
      showsLegend([line('a', { showlegend: true })], {}),
      showsLegend([line('a'), line('b')], { showlegend: false }),
      showsLegend([line('a'), line('b')], { showlegend: true, legend: { visible: false } }),
      showsLegend([line('a'), line('b')], { legend: { visible: true } }),
    ]).toEqual([false, true, false, false, true, true, false, false, true])
  })
})

describe('autoMargins (plotly doAutoMargin)', () => {
  const margin = { l: 80, r: 10, t: 100, b: 80 }
  it('solves the right margin for a legend right of the plot (x = 1.02)', () => {
    // pad = min(12, margins) = 10; push r = 57 + 10 at x = 1.02:
    // newR = (67 + (80 - 500)(1 - 1.02)) / 1.02 = 73.92 → 74
    expect(autoMargins(margin, { width: 500, height: 300 }, [{ x: 1.02, y: 1, l: 0, r: 57, t: 0, b: 48 }]))
      .toEqual({ l: 80, r: 74, t: 100, b: 80, w: 346, h: 120 })
  })
  it('never shrinks a margin that already fits', () => {
    expect(autoMargins({ ...margin, r: 80 }, { width: 500, height: 300 }, [{ x: 1.02, y: 1, l: 0, r: 57, t: 0, b: 48 }]))
      .toEqual({ l: 80, r: 80, t: 100, b: 80, w: 340, h: 120 })
  })
})

describe('a legend taller than `maxheight`', () => {
  // entries are 19px; with 5px above and below, 12 of them need 238. The plot is 200px high
  const tall = (legend: Layout['legend']) => {
    const { plot, legend: l } = scene(Array.from({ length: 12 }, (_, i) => line(`${i}`)), { margin: { l: 50, r: 100, t: 50, b: 50 }, legend })
    const { y, height, scroll } = l!
    return { plot: plot.height, y, height, scroll: scroll && { max: scroll.max, clip: [scroll.clip.y, scroll.clip.height], bar: [scroll.bar.y, scroll.bar.height], barMax: scroll.barMax } }
  }
  it('scrolls past the plot height, or a share of it, or a px height', () => {
    expect([tall({}), tall({ maxheight: 0.5 }), tall({ maxheight: 150, borderwidth: 2 })]).toEqual([
      { plot: 200, y: 50, height: 200, scroll: { max: 38, clip: [50, 200], bar: [54, 200 * 200 / 238], barMax: 192 - 200 * 200 / 238 } },
      { plot: 200, y: 50, height: 100, scroll: { max: 138, clip: [50, 100], bar: [54, 100 * 100 / 238], barMax: 92 - 100 * 100 / 238 } },
      { plot: 200, y: 50, height: 150, scroll: { max: 242 - 150, clip: [52, 146], bar: [54, 150 * 150 / 242], barMax: 142 - 150 * 150 / 242 } },
    ])
  })
  it('fits: moves up to stay in the figure; taller than the figure, starts at its top', () => {
    const fit = (n: number) => {
      const l = scene(Array.from({ length: n }, (_, i) => line(`${i}`)), { margin: { l: 50, r: 100, t: 50, b: 50 }, legend: { maxheight: 2000 } }).legend!
      return [l.y, l.height, l.scroll]
    }
    expect([fit(12), fit(14), fit(26)]).toEqual([[50, 238, null], [300 - 276, 276, null], [0, 504, null]])
  })
  it("`overflow: 'shrink'`: the rows' space goes, then the font, down to 9px; past that it scrolls", () => {
    // [height, font size, row step, scroll]: rows are 15.6px of text (12px font) + 3.4px of space
    const shrunk = (n: number, legend: Layout['legend'] = {}) => {
      const l = scene(Array.from({ length: n }, (_, i) => line(`${i}`)), { margin: { l: 50, r: 100, t: 50, b: 50 }, legend: { overflow: 'shrink', ...legend } }).legend!
      return [l.height, r2(l.font.size), r2(l.items[1].y - l.items[0].y), l.scroll && [l.scroll.max, l.scroll.startAtEnd]]
    }
    expect([shrunk(10), shrunk(12), shrunk(14), shrunk(30), shrunk(30, { scrollstart: 'end' })]).toEqual([
      // fits as is
      [200, 12, 19, null],
      // 187.2px of text: less space
      [200, 12, r2(190 / 12), null],
      // 218.4px of text: no space, a 12 × 190 / 218.4 px font
      [200, r2(12 * 190 / 218.4), r2(12 * 190 / 218.4 * 1.3), null],
      // 9px: 351px of text, scrolling
      [200, 9, 11.7, [161, false]],
      [200, 9, 11.7, [161, true]],
    ])
  })
  it('at least 30px; half the figure when horizontal', () => {
    expect([tall({ maxheight: 5 }).height, tall({ orientation: 'h', entrywidth: 400, y: -0.1 }).height]).toEqual([30, 150])
  })
})

describe('layoutScene legend', () => {
  const margin = { l: 80, r: 10, t: 100, b: 80 }

  it('vertical (default): stacks items right of the plot and pushes the right margin', () => {
    const s = scene([line('A'), line('BB')], { margin })
    // plot area shrinks by the push (see autoMargins above)
    expect(s.plot).toEqual({ x: 80, y: 100, width: 346, height: 120 })
    // lx = 80 + 346 · 1.02; items at bw + Σh + h/2 + itemGap, h = max(15.6, 16) + 3 = 19
    const lx = 80 + 346 * 1.02
    expect({ x: s.legend!.x, y: s.legend!.y, width: s.legend!.width, height: s.legend!.height }).toEqual({ x: lx, y: 100, width: 57, height: 48 })
    expect(items(s.legend)).toEqual([['A', lx, 114.5], ['BB', lx, 133.5]])
    const a = s.legend!.items[0]
    expect(a.text).toEqual({ x: lx + 40, y: 114.5 + 0.3 * 15.6, lines: ['A'] })
    expect(a.line).toEqual({ x1: lx + 5, x2: lx + 35, y: 114.5, color: '#1f77b4', width: 2, dasharray: '' })
    expect(a.hit).toEqual({ x: lx, y: 105, width: 52, height: 19 })
  })

  it('horizontal below the plot: one row when it fits, wrapped rows otherwise', () => {
    const oneRow = scene([line('A'), line('B')], { margin, legend: { orientation: 'h', y: -0.2 } })
    // widths 40 + 6 each; next = w + itemGap
    const ly = oneRow.legend!.y
    expect(items(oneRow.legend).map(([n, x, y]) => [n, (x as number) - 80, (y as number) - ly])).toEqual([['A', 0, 14.5], ['B', 51, 14.5]])
    const names = ['n0', 'n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8']
    const wrapped = scene(names.map(n => line(n)), { margin, legend: { orientation: 'h', y: -0.2 } })
    const rows = new Map<number, string[]>()
    for (const i of wrapped.legend!.items) rows.set(i.y, [...(rows.get(i.y) ?? []), i.name])
    // not one row (9 · 52 + 8 · 5 > 410): fixed 57px slots, wrapping once `57 + offsetX - 5 ≥ 410`
    expect([...rows.values()]).toEqual([['n0', 'n1', 'n2', 'n3', 'n4', 'n5', 'n6'], ['n7', 'n8']])
  })

  it('orders by legendrank, reverses stacked bars, and draws `legendonly` entries dimmed', () => {
    const bars = (barmode: Layout['barmode']) => scene([
      { type: 'bar', name: 'a', x: [1], y: [1] },
      { type: 'bar', name: 'b', x: [1], y: [2], visible: 'legendonly' },
      { type: 'bar', name: 'c', x: [1], y: [3], legendrank: 1 },
    ], { margin, barmode })
    expect(bars('group').legend!.items.map(i => [i.name, i.opacity])).toEqual([['c', 1], ['a', 1], ['b', 0.5]])
    expect(bars('stack').legend!.items.map(i => i.name)).toEqual(['b', 'a', 'c'])
  })

  it('groups by legendgroup (default traceorder `grouped`), one entry per `showlegend` trace', () => {
    const s = scene([
      line('g1a', { legendgroup: 'g1' }),
      line('g2a', { legendgroup: 'g2' }),
      line('shadow', { legendgroup: 'g1', showlegend: false }),
      line('g1b', { legendgroup: 'g1' }),
    ], { margin })
    // groups g1 = [g1a, g1b], g2 = [g2a]; vertical groups are `tracegroupgap` (10) apart
    const ly = s.legend!.y
    expect(s.legend!.items.map(i => [i.name, i.y - ly])).toEqual([['g1a', 14.5], ['g1b', 33.5], ['g2a', 62.5]])
  })

  it("`grouped+reversed` (stacked bars with legendgroups): each group's entries reversed, the groups in order (plotly: get_legend_data)", () => {
    const s = scene([
      { type: 'bar', name: 'a1', legendgroup: 'a', x: [1], y: [1] },
      { type: 'bar', name: 'b', legendgroup: 'b', x: [1], y: [1] },
      { type: 'bar', name: 'a2', legendgroup: 'a', x: [1], y: [1] },
      line('c'),
    ], { margin, barmode: 'stack' })
    expect(s.legend!.items.map(i => i.name)).toEqual(['a2', 'a1', 'b', 'c'])
  })

  it('draws marker, line+marker and bar symbols with plotly bounds', () => {
    const s = scene([
      { type: 'scatter', mode: 'markers', name: 'm', x: [1], y: [1], marker: { size: 30, color: '#f00', opacity: 0.1 } },
      { type: 'scatter', mode: 'lines+markers', name: 'lm', x: [1], y: [1], line: { width: 14, dash: 'dot' } },
      { type: 'bar', name: 'b', x: [1], y: [1], marker: { color: ['#0f0', '#00f'], line: { width: 7, color: '#000' } } },
    ], { margin })
    const [m, lm, b] = s.legend!.items
    expect([m.line, { ...m.marker, x: m.marker!.x - m.x, y: m.marker!.y - m.y }]).toEqual([null, { x: 20, y: 0, r: 8, symbol: 'circle', color: '#f00', opacity: 0.2, lineColor: '#444', lineWidth: 0 }])
    expect([lm.line!.width, lm.line!.dasharray, lm.marker!.r, lm.marker!.opacity]).toEqual([10, '10px,10px', 3, 1])
    expect({ ...b.bar!, x: b.bar!.x - b.x, y: b.bar!.y - b.y }).toEqual({ x: 14, y: -6, width: 12, height: 12, fill: '#0f0', pattern: null, stroke: '#000', strokeWidth: 5 })
  })

  describe('`itemwidth` (pltly: below 30) and `itemtextgap` (pltly)', () => {
    const entries: Trace[] = [
      line('A'),
      { type: 'bar', name: 'B', x: [1], y: [1] },
      { type: 'scatter', mode: 'markers', name: 'C', x: [1], y: [1], marker: { size: 14 } },
    ]
    // each item's symbol and text, relative to its origin (and the first item's, for `x`)
    const geom = (legend: Layout['legend']) => {
      const its = scene(entries, { margin, legend }).legend!.items
      return its.map(i => ({
        x: i.x - its[0].x,
        line: i.line && [i.line.x1 - i.x, i.line.x2 - i.x],
        bar: i.bar && [i.bar.x - i.x, i.bar.width],
        marker: i.marker && [i.marker.x - i.x, i.marker.r],
        text: i.text.x - i.x,
        hit: i.hit.width,
      }))
    }

    it('a narrow slot: lines span it; bar squares and markers shrink to it, centered; text 10px past it', () => {
      // slot 5–15, its center 10
      expect(geom({ itemwidth: 10 }).map(({ x: _, hit: __, ...g }) => g)).toEqual([
        { line: [5, 15], bar: null, marker: null, text: 20 },
        { line: null, bar: [5, 10], marker: null, text: 20 },
        { line: null, bar: null, marker: [10, 5], text: 20 },
      ])
    })

    it('`itemtextgap`: in a row, each text that far past its own symbol as drawn; in a column, at the farthest', () => {
      // slot 5–19, center 12: the line ends at 19, the (12px) square at 18, the (14px) marker at 19 → texts at 23, 22, 23;
      // one row (6px names): each item is its text's x + 6 wide, + 5 to the next
      expect(geom({ orientation: 'h', itemwidth: 14, itemtextgap: 4 })).toEqual([
        { x: 0, line: [5, 19], bar: null, marker: null, text: 23, hit: 34 },
        { x: 34, line: null, bar: [6, 12], marker: null, text: 22, hit: 33 },
        { x: 67, line: null, bar: null, marker: [12, 7], text: 23, hit: 34 },
      ])
      expect(geom({ itemwidth: 14, itemtextgap: 4 }).map(g => [g.text, g.hit])).toEqual([[23, 29], [23, 29], [23, 29]])
    })
  })

  describe('`rows` (pltly): balanced, filled', () => {
    const names = Array.from({ length: 20 }, (_, i) => `n${String(i).padStart(2, '0')}`)
    // rows of [name, x from the legend's left]
    const legendRows = (legend: Layout['legend']) => {
      const l = scene(names.map(n => line(n)), { margin, legend: { orientation: 'h', ...legend } }).legend!
      const byY = new Map<number, [string, number][]>()
      for (const i of l.items) byY.set(i.y, [...byY.get(i.y) ?? [], [i.name, r2(i.x - l.x)]])
      return { counts: [...byY.values()].map(r => r.length), rows: [...byY.values()], width: l.width }
    }

    it("balanced: plotly's count per row (58px items in 63px columns, 6 within the plot's 410px), spread evenly", () => {
      expect(legendRows({}).counts).toEqual([6, 6, 6, 2])
      const { counts, rows, width } = legendRows({ rows: 'balanced' })
      expect([counts, rows[0].map(([, x]) => x), width]).toEqual([[5, 5, 5, 5], [0, 63, 126, 189, 252], 315])
    })

    it("fill: each row spans the legend's width, its first entry at the left and its last `itemGap` short of the right", () => {
      // (410 − 5 − 5 · 58) / 4 = 28.75 between entries
      const { counts, rows, width } = legendRows({ rows: 'fill' })
      expect([counts, rows[3], width]).toEqual([[5, 5, 5, 5], [['n15', 0], ['n16', 86.75], ['n17', 173.5], ['n18', 260.25], ['n19', 347]], 410])
    })

    it("with `xref: 'container'`, rows run to the figure's edge from the anchor", () => {
      const bottom = { xref: 'container', yref: 'container', y: 0, yanchor: 'bottom' } as const
      // 500px from x 0: 8 columns, so 3 rows
      expect(legendRows({ ...bottom, rows: 'balanced', x: 0 }).counts).toEqual([7, 7, 6])
      // centered at 0.5: the whole width too
      expect(legendRows({ ...bottom, rows: 'fill', x: 0.5, xanchor: 'center' }).width).toEqual(500)
    })

    it("with `xref: 'container'` and `yref: 'paper'`, the full-width rows reserve the right side, as plotly; the plot keeps 64px", () => {
      // crashes' YTD and by-month charts: rows on the figure's width, below the plot by a paper y. plotly reserves
      // `x`'s side (`expandMargin`), here the whole width, which left the plot 0px wide and its x range NaN
      const legend = { orientation: 'h', rows: 'fill', xref: 'container', x: 0.5, xanchor: 'center', y: -0.08, yanchor: 'top' } as const
      const names = Array.from({ length: 25 }, (_, i) => `'${String(i).padStart(2, '0')}`)
      const plot = (x: Trace['x']) => scene(names.map(n => line(n, { x })), { margin: { l: 0, r: 5, t: 0, b: 80 }, showlegend: true, legend }).plot
      expect([plot(['2026-01-01', '2026-02-01']).width, plot(['Jan', 'Feb'] as Trace['x']).width]).toEqual([64, 64])
    })
  })

  describe('custom items (`legendItemSize`)', () => {
    const size: LegendItemSize = e => ({ width: 20 + e.name.length * 6, height: 16 })
    const custom = (legend: Layout['legend'], extra: Partial<Parameters<typeof layoutScene>[2]> = {}) => {
      const l = layoutScene(
        [line('a'), line('bb'), line('ccc')],
        { width: 500, height: 300, margin, legend },
        { width: 500, height: 300, measureText, legendItemSize: size, ...extra },
      ).legend!
      // relative to the legend's origin: each item's origin, box and hit width
      return l.items.map(i => ({
        name: i.name,
        at: [r2(i.x - l.x), r2(i.y - l.y)],
        box: i.custom && [r2(i.custom.x - l.x), r2(i.custom.y - l.y), i.custom.width, i.custom.height],
        hit: i.hit.width,
        drawn: [i.line, i.marker, i.bar, i.fill, i.sample, i.text.lines],
      }))
    }
    const NOTHING = [null, null, null, null, null, []]

    it("horizontal: the declared boxes, `itemGap` apart, in place of plotly's symbol and text", () => {
      // widths 26, 32, 38; each row's center 5px + half a box down
      expect(custom({ orientation: 'h' })).toEqual([
        { name: 'a', at: [0, 13], box: [0, 5, 26, 16], hit: 31, drawn: NOTHING },
        { name: 'bb', at: [31, 13], box: [31, 5, 32, 16], hit: 37, drawn: NOTHING },
        { name: 'ccc', at: [68, 13], box: [68, 5, 38, 16], hit: 43, drawn: NOTHING },
      ])
    })

    it('vertical: one column of boxes, each hit area the widest', () => {
      expect(custom({}).map(({ at, box, hit }) => [at, box, hit])).toEqual([
        [[0, 13], [0, 5, 26, 16], 38],
        [[0, 29], [0, 21, 32, 16], 38],
        [[0, 45], [0, 37, 38, 16], 38],
      ])
    })
  })

  describe('`legendEntry`: what a custom item is told', () => {
    const entries = (data: Trace[]) => {
      const seen: LegendEntry[] = []
      layoutScene(data, { width: 500, height: 300, margin, showlegend: true }, { width: 500, height: 300, measureText, legendItemSize: e => { seen.push(e); return { width: 10, height: 10 } } })
      return [...new Map(seen.map(e => [e.trace, e])).values()]
    }

    it('kinds and colors, by trace', () => {
      expect(entries([
        line('dashed', { line: { color: '#123456', dash: 'dot' } }),
        line('both', { mode: 'lines+markers', line: { color: '#111111' }, marker: { color: '#222222' } }),
        line('area', { fill: 'tozeroy', line: { color: '#333333' }, fillcolor: '#444444' }),
        { type: 'bar', name: 'bars', x: [0, 1], y: [1, 2], marker: { color: '#555555' }, opacity: 0.5 },
        line('off', { mode: 'markers', marker: { color: '#666666' }, visible: 'legendonly' }),
      ] as Trace[])).toEqual([
        { trace: 0, name: 'dashed', legendgroup: '', kinds: ['line'], color: '#123456', colors: { line: '#123456' }, dash: 'dot', opacity: 1, hidden: false },
        { trace: 1, name: 'both', legendgroup: '', kinds: ['line', 'marker'], color: '#111111', colors: { line: '#111111', marker: '#222222' }, dash: null, opacity: 1, hidden: false },
        { trace: 2, name: 'area', legendgroup: '', kinds: ['fill', 'line'], color: '#333333', colors: { fill: '#444444', line: '#333333' }, dash: null, opacity: 1, hidden: false },
        { trace: 3, name: 'bars', legendgroup: '', kinds: ['bar'], color: '#555555', colors: { bar: '#555555' }, dash: null, opacity: 0.5, hidden: false },
        { trace: 4, name: 'off', legendgroup: '', kinds: ['marker'], color: '#666666', colors: { marker: '#666666' }, dash: null, opacity: 1, hidden: true },
      ])
    })
  })

  it('names unnamed traces `trace <i>`', () => {
    expect(scene([{ x: [1], y: [1] }, { x: [1], y: [2] }], { margin }).legend!.items.map(i => i.name)).toEqual(['trace 0', 'trace 1'])
  })
})

describe('`legend.showall`', () => {
  const toggle = { swatch: { click: 'toggle' as const }, showall: true }
  /** Each item: name, trace index (the show-all item's is `SHOW_ALL_TRACE`, -1), y */
  const rows = (data: Trace[], legend: Layout['legend']) => scene(data, { legend }).legend?.items.map(i => [i.name, i.trace, i.y]) ?? null
  it('"Hide all" last while any trace shows, "Show all" when none do; only with a part that toggles', () => {
    expect(rows([line('a'), line('b')], toggle)).toEqual([['a', 0, 114.5], ['b', 1, 133.5], ['Hide all', -1, 152.5]])
    const last = (data: Trace[]) => rows(data, toggle)!.slice(-1)[0].slice(0, 2)
    expect(last([line('a', { visible: 'legendonly' }), line('b', { visible: 'legendonly' })])).toEqual(['Show all', -1])
    expect(last([line('a', { visible: 'legendonly' }), line('b')])).toEqual(['Hide all', -1])
    expect(rows([line('a'), line('b')], { itemclick: 'toggle', showall: true })?.map(r => r[0])).toEqual(['a', 'b', 'Hide all'])
    expect(rows([line('a'), line('b')], { showall: true })?.map(r => r[0])).toEqual(['a', 'b'])
  })
  it('a group of its own in a grouped legend (after the group gap)', () => {
    const data = [line('a', { legendgroup: 'g' }), line('b', { legendgroup: 'g' }), line('c', { legendgroup: 'h' })]
    // (19px rows; 10px between groups)
    expect(rows(data, toggle)).toEqual([['a', 0, 114.5], ['b', 1, 133.5], ['c', 2, 162.5], ['Hide all', -1, 191.5]])
  })
})

describe('shapes as legend items (`shapes[].showlegend`)', () => {
  const shapes: Layout['shapes'] = [
    { type: 'line', x0: 0.2, x1: 0.2, y0: 0, y1: 1, name: 'Easter', showlegend: true, legendgroup: 'easter', line: { color: '#e6550d', width: 3 } },
    { type: 'line', x0: 0.6, x1: 0.6, y0: 0, y1: 1, legendgroup: 'easter', line: { color: '#e6550d', width: 3 } },
    { type: 'rect', x0: 0.4, x1: 0.5, y0: 0, y1: 1, name: 'Thanksgiving', showlegend: true, fillcolor: '#9467bd', line: { width: 0 } },
    { type: 'rect', x0: 0.7, x1: 0.8, y0: 0, y1: 1, name: 'off', showlegend: true, visible: 'legendonly' },
  ]
  it("after the traces' items; a line shape's a line, a rect's a square in its fill; `legendonly` dimmed", () => {
    const { legend } = scene([line('a', { showlegend: false })], { shapes })
    expect(legend!.items.map(i => ({ name: i.name, trace: i.trace, opacity: i.opacity, line: i.line && { color: i.line.color, width: i.line.width }, marker: i.marker && { symbol: i.marker.symbol, color: i.marker.color, r: i.marker.r } }))).toEqual([
      { name: 'Easter', trace: -2, opacity: 1, line: { color: '#e6550d', width: 3 }, marker: null },
      { name: 'Thanksgiving', trace: -4, opacity: 1, line: null, marker: { symbol: 'square', color: '#9467bd', r: 6 } },
      { name: 'off', trace: -5, opacity: 0.5, line: null, marker: { symbol: 'square', color: 'rgba(0,0,0,0)', r: 6 } },
    ])
  })
  it('showsLegend: one shape item is enough (its `showlegend` is explicit); `visible: false` ones aren\'t', () => {
    expect([
      showsLegend([line('a', { showlegend: false })], { shapes: [shapes[0]] }),
      showsLegend([], { shapes: [{ ...shapes[0], visible: false }] }),
      showsLegend([], { shapes: [shapes[1]] }),
    ]).toEqual([true, false, false])
  })
})

describe("`legend.placement: 'x'`: items over their x, in tiers", () => {
  const flag = { at: 5, drawn: 5, end: 21, top: 0, color: 'c' }
  const bounds = { lo: 0, hi: 1060, gap: 10, start: 50, fromRight: false }
  /** Each slot as `[tier, left, pole]`, and `'flip'` when flipped */
  const placed = (slots: StripSlot[]) => slots.map(s => s.flip ? [s.tier, s.left, s.pole, 'flip'] : [s.tier, s.left, s.pole])
  const days: [string, number | null, number][] = [
    ['DST starts', 189, 100], ['Memorial Day', 402, 120], ['Labor Day', 670, 98],
    ['Halloween', 830, 102], ['DST ends', 839, 94], ['Thanksgiving', 899, 114], ['Hide all', null, 50],
  ]

  it("/days' moving days: the fewest tiers with no crossing, items flipped (text before their x) where that saves one; no x: from `start`", () => {
    expect(placed(stripTiers(days.map(([, x, width]) => ({ x, width, pole: flag })), bounds))).toEqual([
      [0, 184, 189], [0, 397, 402],
      // (Labor Day and Halloween flipped, leftward from their x: Halloween's text clears Thanksgiving's, DST ends
      // over both, its pole clear of Halloween's text)
      [0, 577, 670, 'flip'], [0, 733, 830, 'flip'], [1, 834, 839], [0, 894, 899],
      [0, 50, null],
    ])
  })

  it('no x: packed from the right end (`fromRight`), past items and the poles that pass through a tier', () => {
    const items = [{ x: 950, width: 40, pole: flag }, { x: 700, width: 280, pole: flag }, { x: null, width: 60, pole: flag }]
    // (700's item can't flip, past `lo`: overlapping 950's, it's in tier 1, its pole through tier 0 at 700; the last
    // fits in tier 0 between that pole and 950's item)
    expect(placed(stripTiers(items, { ...bounds, lo: 500, start: 1000, fromRight: true }))).toEqual([[0, 945, 950], [1, 695, 700], [0, 875, null]])
    // (from the left, the same tier: after 700's pole)
    expect(placed(stripTiers(items, { ...bounds, lo: 500, start: 690, fromRight: false }))).toEqual([[0, 945, 950], [1, 695, 700], [0, 703, null]])
    // (with room to flip, all three in tier 0: 700's text before its x)
    expect(placed(stripTiers(items, { ...bounds, start: 1000, fromRight: true }))).toEqual([[0, 945, 950], [0, 425, 700, 'flip'], [0, 875, null]])
  })

  it('items past the right end flip, their text before their x: a crowd there rises rightward', () => {
    const items = [{ x: 950, width: 114, pole: flag }, { x: 900, width: 94, pole: flag }]
    expect(placed(stripTiers(items, { ...bounds, hi: 1000 }))).toEqual([[1, 841, 950, 'flip'], [0, 811, 900, 'flip']])
    // (past `STRIP_SEARCH`, only those that wouldn't fit)
    const many = [...items, ...Array.from({ length: 8 }, (_, i) => ({ x: 10 + 40 * i, width: 20, pole: flag }))]
    expect(placed(stripTiers(many, { ...bounds, hi: 1000 })).slice(0, 3)).toEqual([[1, 841, 950, 'flip'], [0, 811, 900, 'flip'], [0, 5, 10]])
    // (one a little past it moves in, unflipped, as long as its pole still meets its symbol (5–21px in))
    expect(placed(stripTiers([{ x: 960, width: 50, pole: flag }], { ...bounds, hi: 1000 }))).toEqual([[0, 950, 960]])
    expect(placed(stripTiers([{ x: 980, width: 50, pole: flag }], { ...bounds, hi: 1000 }))).toEqual([[0, 935, 980, 'flip']])
  })

  it("`prior`: the last layout's tiers and flips stand while they still work, with no more crossings or tiers", () => {
    const at = (h: number, d: number) => days.map(([name, x, width]) => ({ x: name === 'Halloween' ? h : name === 'DST ends' ? d : x, width, pole: flag }))
    const last = stripTiers(at(830, 839), bounds).map(({ tier, flip }) => ({ tier, flip }))
    // (Halloween to 820, DST ends to 850: afresh, Labor Day unflips and Halloween goes up a tier; kept, as they were,
    // and with an empty tier between (an item gone), closed up)
    const kept = [[0, 184, 189], [0, 397, 402], [0, 577, 670, 'flip'], [0, 723, 820, 'flip'], [1, 845, 850], [0, 894, 899], [0, 50, null]]
    expect([
      placed(stripTiers(at(820, 850), bounds)),
      placed(stripTiers(at(820, 850), bounds, last)),
      placed(stripTiers(at(820, 850), bounds, last.map(p => ({ ...p, tier: 2 * p.tier })))),
    ]).toEqual([
      [[0, 184, 189], [0, 397, 402], [0, 665, 670], [1, 723, 820, 'flip'], [1, 845, 850], [0, 894, 899], [0, 50, null]],
      kept,
      kept,
    ])
    const fresh = placed(stripTiers(at(830, 839), bounds))
    expect([
      // (swapped: DST ends' pole would pass through Halloween's text, a crossing the search avoids)
      placed(stripTiers(at(836, 833), bounds, last)),
      // (each in its own tier)
      placed(stripTiers(at(830, 839), bounds, last.map((p, i) => ({ ...p, tier: i })))),
      // (all in one: overlapping)
      placed(stripTiers(at(830, 839), bounds, last.map(p => ({ ...p, tier: 0 })))),
      // (one without: new)
      placed(stripTiers(at(830, 839), bounds, last.map((p, i) => i === 4 ? undefined : p))),
    ]).toEqual([
      placed(stripTiers(at(836, 833), bounds)),
      fresh,
      fresh,
      fresh,
    ])
    // (two apart, one over the other: valid, but a tier more than needed, as after a phone turns)
    const apart = [{ x: 100, width: 50, pole: flag }, { x: 500, width: 50, pole: flag }]
    expect(placed(stripTiers(apart, bounds, [{ tier: 0, flip: false }, { tier: 1, flip: false }]))).toEqual([[0, 95, 100], [0, 495, 500]])
  })

  it('one that has to move in from an end crosses its own pole, the last resort', () => {
    // (too wide to stand on either side of its x)
    expect(placed(stripTiers([{ x: 500, width: 900, pole: flag }], { ...bounds, hi: 1000 }))).toEqual([[0, 100, 500]])
  })

  // (the layout keeps poles 2px clear of items where it can: x's closer than that are drawn as near as they are)
  it('a random sweep: no two items in a tier within `gap`, and no pole through anything drawn of an item below it', () => {
    let seed = 7
    const rand = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31
    for (let n = 0; n < 200; n++) {
      const items = Array.from({ length: 2 + floor(rand() * 9) }, () => ({ x: rand() < 0.1 ? null : 40 + rand() * 900, width: 30 + rand() * 120, pole: flag }))
      // (wide enough that nothing moves to fit)
      const slots = stripTiers(items, { ...bounds, hi: 2000 })
      for (const s of slots) {
        for (const o of slots) {
          if (o === s) continue
          if (o.tier === s.tier) expect([n, o.left >= s.right + 10 || o.right <= s.left - 10]).toEqual([n, true])
          if (s.pole !== null && o.tier < s.tier) expect([n, s.pole < o.drawn[0] || s.pole > o.drawn[1]]).toEqual([n, true])
        }
      }
    }
  })

  it('in a figure: each pole at its x on the axis, down to the plot; the strip above pushes the top margin; an x off the range is left out', () => {
    const shapes: Layout['shapes'] = [
      { type: 'line', xref: 'x', x0: 2, x1: 2, y0: 0, y1: 1, yref: 'paper', name: 'two', showlegend: true, legendx: 2, line: { color: '#e6550d', width: 2 } },
      { type: 'line', xref: 'x', x0: 2.2, x1: 2.2, y0: 0, y1: 1, yref: 'paper', name: 'near two', showlegend: true, legendx: 2.2, line: { color: '#31a354', width: 2 } },
      { type: 'line', xref: 'x', x0: 8, x1: 8, y0: 0, y1: 1, yref: 'paper', name: 'eight', showlegend: true, legendx: 8, line: { color: '#756bb1', width: 2 } },
      { type: 'line', xref: 'x', x0: 0, x1: 0, y0: 0, y1: 1, yref: 'paper', name: 'off', showlegend: true, legendx: 20, line: { color: '#636363', width: 2 } },
    ]
    const s = scene([line('a', { x: [0, 10], showlegend: false })], {
      margin: { t: 10, b: 30, l: 40, r: 20 }, xaxis: { range: [0, 10] }, shapes, legend: { placement: 'x' },
    })
    const { x, y, width } = s.plot
    const px = (v: number) => r2(x + width * v / 10)
    const legend = s.legend!
    expect(legend.items.map(i => [i.name, i.pole && r2(i.pole.x), i.pole && r2(i.pole.y2), i.pole?.color ?? null])).toEqual([
      ['two', px(2), r2(y), '#e6550d'],
      ['near two', px(2.2), r2(y), '#31a354'],
      ['eight', px(8), r2(y), '#756bb1'],
    ])
    // (two tiers: "near two" over its x, "two" a tier above it)
    const rows = [...new Set(legend.items.map(i => r2(i.y)))]
    const [upper, lower] = [min(...rows), max(...rows)]
    expect([rows.length, legend.items.map(i => [i.name, r2(i.y)])]).toEqual([2, [['two', upper], ['near two', lower], ['eight', lower]]])
    // (the strip sits right over the plot, which it pushed down)
    expect([r2(legend.y + legend.height), y > 10, legend.tiers]).toEqual([r2(y), true, 2])
  })

  it('items over one x keep the legend\'s order, whatever tiers they had last (the keys step through them so)', () => {
    const shapes: Layout['shapes'] = ['a', 'b'].map((name, i) => ({ type: 'line' as const, xref: 'x' as const, x0: 5, x1: 5, y0: 0, y1: 1, yref: 'paper' as const, name, showlegend: true, legendx: 5, line: { color: ['#e6550d', '#31a354'][i], width: 2 } }))
    const layout: Layout = { margin: { t: 10, b: 30, l: 40, r: 20 }, xaxis: { range: [0, 10] }, shapes, legend: { placement: 'x' } }
    const fresh = scene([line('a', { x: [0, 10], showlegend: false })], layout).legend!
    const swapped = fresh.strip!.map(t => ({ ...t, tier: 1 - t.tier }))
    const kept = scene([line('a', { x: [0, 10], showlegend: false })], layout, { legendStrip: swapped }).legend!
    expect([fresh, kept].map(l => [l.items.map(i => i.name), l.strip!.map(t => [t.name, t.tier])])).toEqual([
      [['a', 'b'], fresh.strip!.map(t => [t.name, t.tier])],
      [['a', 'b'], swapped.map(t => [t.name, t.tier])],
    ])
  })

  it("without the `strip` module: an error naming the import; with `strict: false`, a warning and a row (no poles)", () => {
    const shapes: Layout['shapes'] = [2, 8].map(v => ({ type: 'line' as const, xref: 'x' as const, x0: v, x1: v, y0: 0, y1: 1, yref: 'paper' as const, name: `at ${v}`, showlegend: true, legendx: v }))
    const layout: Layout = { margin: { t: 10, b: 30, l: 40, r: 20 }, xaxis: { range: [0, 10] }, shapes, legend: { placement: 'x' } }
    const data = [line('a', { x: [0, 10], showlegend: false })]
    expect(() => scene(data, layout, { modules: [] })).toThrow(new UnsupportedFeatureError("legend.placement: 'x'", "needs `strip` from 'pltly/svg/modules', in `modules`"))
    const warned: string[] = []
    const s = scene(data, layout, { modules: [], strict: false, warn: m => warned.push(m) })
    expect({ items: s.legend!.items.map(i => [i.name, i.pole]), tiers: s.legend!.tiers, warned }).toEqual({
      items: [['at 2', null], ['at 8', null]],
      tiers: undefined,
      warned: ["pltly/svg: ignoring unsupported legend.placement: 'x' (needs `strip` from 'pltly/svg/modules', in `modules`)"],
    })
  })

  it('zoomed: items off the range are left out, and `legendStripTiers` keeps the strip as tall (the plot stays put)', () => {
    const shapes: Layout['shapes'] = [2, 2.2, 8].map((v, i) => ({ type: 'line' as const, xref: 'x' as const, x0: v, x1: v, y0: 0, y1: 1, yref: 'paper' as const, name: `at ${v}`, showlegend: true, legendx: v, line: { color: ['#e6550d', '#31a354', '#756bb1'][i], width: 2 } }))
    const layout: Layout = { margin: { t: 10, b: 30, l: 40, r: 20 }, shapes, legend: { placement: 'x', showall: true, swatch: { click: 'toggle' } } }
    const full = scene([line('a', { x: [0, 10], showlegend: false })], { ...layout, xaxis: { range: [0, 10] } })
    const zoomed = (opts: Partial<LayoutSceneOpts>) => scene([line('a', { x: [0, 10], showlegend: false })], { ...layout, xaxis: { range: [5, 10] } }, opts)
    const [fresh, kept] = [zoomed({}), zoomed({ legendStripTiers: full.legend!.tiers })]
    expect([full, fresh, kept].map(s => [s.legend!.items.map(i => i.name), s.legend!.tiers, r2(s.plot.y)])).toEqual([
      [['Hide all', 'at 2', 'at 2.2', 'at 8'], 2, r2(full.plot.y)],
      [['Hide all', 'at 8'], 1, r2(fresh.plot.y)],
      [['Hide all', 'at 8'], 2, r2(full.plot.y)],
    ])
    expect(fresh.plot.y < full.plot.y).toBe(true)
  })
})

describe("`legend.poles: 'bent'`: items in rows, poles bent across to their x", () => {
  const flag = { at: 5, drawn: 5, end: 21, top: 0, color: 'c' }
  const days: [number | null, number][] = [[189, 100], [402, 120], [670, 98], [830, 102], [839, 94], [899, 114], [null, 50]]
  /** /days' moving days (and "Hide all", no x), their x's and the strip's width scaled by `k` */
  const scaled = (k: number) => ({
    items: days.map(([x, width]) => ({ x: x === null ? null : Math.round(x * k), width, pole: flag })),
    bounds: { lo: 0, hi: Math.round(1060 * k), gap: 10, start: 0, fromRight: false },
  })
  /** Each slot as `[row, left, pole]`; bent, with `→ x @ y` (its lane's y in the band); `'flip'` when flipped */
  const placed = (slots: StripSlot[]) => slots.map(s => [s.tier, s.left, s.pole, ...s.bend ? [`→ ${s.bend.to} @ ${s.bend.y}`] : [], ...s.flip ? ['flip'] : []])
  const tiers = (slots: StripSlot[]) => Math.max(...slots.map(s => s.tier + 1))

  it('as wide as straight poles need 2 tiers: one row, the crowd at the right end bent apart, its runs in one lane', () => {
    const { items, bounds } = scaled(1)
    const { slots, rows, band } = stripBent(items, bounds, 20)
    expect({ straight: tiers(stripTiers(items, bounds)), rows, band }).toEqual({ straight: 2, rows: 1, band: 4 })
    expect(placed(slots)).toEqual([
      [0, 184, 189], [0, 397, 402],
      [0, 622, 627, '→ 670 @ 2'], [0, 730, 735, '→ 830 @ 2'], [0, 842, 847, '→ 839 @ 2'], [0, 946, 951, '→ 899 @ 2'],
      [0, 0, null],
    ])
  })

  it("half as wide (straight: 4 tiers): 2 rows, each pole in the row above dropping between the items below it", () => {
    const { items, bounds } = scaled(0.5)
    const { slots, rows, band } = stripBent(items, bounds, 20)
    expect({ straight: tiers(stripTiers(items, bounds)), rows, band }).toEqual({ straight: 4, rows: 2, band: 4 })
    // (row 1's poles at 201, 348 and 472: past row 0's text, DST starts' (95–190), Labor Day's (242–335) and DST ends'
    // (350–439), by 2px or more)
    expect(placed(slots)).toEqual([
      [0, 90, 95], [1, 86, 201, 'flip'], [0, 242, 335, 'flip'],
      [1, 251, 348, '→ 415 @ 2', 'flip'], [0, 350, 439, '→ 420 @ 2', 'flip'], [1, 363, 472, '→ 450 @ 2', 'flip'],
      [0, 0, null],
    ])
  })

  it('runs that meet, going the same way, take lanes in turn: the one dropping within the other\'s run goes above it', () => {
    const { items, bounds } = scaled(0.4)
    const { slots, rows, band } = stripBent(items, bounds, 20)
    expect({ straight: tiers(stripTiers(items, bounds)), rows, band }).toEqual({ straight: 4, rows: 2, band: 8 })
    // (DST ends' run, 378 → 336, and Thanksgiving's, 411 → 360: DST ends drops within Thanksgiving's, and Thanksgiving
    // leaves the band within DST ends', so DST ends' lane is above)
    expect(placed(slots)).toEqual([
      [0, 71, 76], [1, 58, 173, '→ 161 @ 2', 'flip'], [0, 181, 274, '→ 268 @ 2', 'flip'],
      [1, 190, 287, '→ 332 @ 2', 'flip'], [0, 289, 378, '→ 336 @ 2', 'flip'], [1, 302, 411, '→ 360 @ 6', 'flip'],
      [0, 0, null],
    ])
  })

  it("a pole pushed under half a px from its x (here, by the strip's left bound) goes straight down at its x, not beside it", () => {
    const { items, bounds } = scaled(1)
    const { slots } = stripBent([{ x: 5.2, width: 50, pole: flag }, ...items], { ...bounds, lo: 0.5 }, 20)
    expect(placed(slots).slice(0, 2)).toEqual([[0, 0.5, 5.2], [0, 184, 189]])
  })

  it("`prior`: the last layout's rows and flips stand while they still work, so a pan (every x moved) doesn't rearrange them", () => {
    const { items, bounds } = scaled(0.5)
    const last = stripBent(items, bounds, 20).slots.map(({ tier, flip }) => ({ tier, flip }))
    // (panned 32px left: afresh, the rows and flips change; 24px, they're as they were)
    const panned = (dx: number) => items.map(it => ({ ...it, x: it.x === null ? null : it.x - dx }))
    const rowsFlips = (r: ReturnType<typeof stripBent>) => r.slots.map(s => [s.tier, s.flip])
    expect([
      rowsFlips(stripBent(panned(32), bounds, 20)),
      rowsFlips(stripBent(panned(32), bounds, 20, last)),
      rowsFlips(stripBent(panned(24), bounds, 20)),
    ]).toEqual([
      [[0, false], [1, false], [1, false], [0, false], [1, false], [0, false], [0, false]],
      last.map(({ tier, flip }) => [tier, flip]),
      last.map(({ tier, flip }) => [tier, flip]),
    ])
  })

  it("`held`: within the strip's height so far, the last rows and flips stand, though afresh they'd be a lane shorter (the plot doesn't move either way)", () => {
    const { items, bounds } = scaled(0.4)
    const first = stripBent(items, bounds, 20)
    const last = first.slots.map(({ tier, flip }) => ({ tier, flip }))
    const moved = items.map((it, i) => i === 2 ? { ...it, x: 215 } : it)
    const laid = (r: ReturnType<typeof stripBent>) => ({ rows: r.rows, band: r.band, rowsFlips: r.slots.map(s => [s.tier, s.flip]) })
    expect({ held: first.rows * 20 + first.band, without: laid(stripBent(moved, bounds, 20, last)), with: laid(stripBent(moved, bounds, 20, last, 48)) }).toEqual({
      held: 48,
      without: { rows: 2, band: 4, rowsFlips: [[0, true], [1, true], [0, true], [1, true], [0, true], [1, true], [0, false]] },
      with: { rows: 2, band: 8, rowsFlips: last.map(({ tier, flip }) => [tier, flip]) },
    })
  })

  it('`minLanes`: the band holds that many lanes where fewer poles bend (here, none)', () => {
    const items = [{ x: 100, width: 80, pole: flag }, { x: 140, width: 80, pole: flag }]
    const bounds = { lo: 0, hi: 200, gap: 10, start: 0, fromRight: false }
    const { slots, rows, band } = stripBent(items, bounds, 20, undefined, 0, 2)
    expect({ slots: placed(slots), rows, band }).toEqual({ slots: [[0, 25, 100, 'flip'], [0, 120, 140]], rows: 1, band: 8 })
  })

  it('in a scene: bent poles drawn down to their lane, across and down; zoomed, `legendStripBand` keeps the band as tall (the plot stays put)', () => {
    const shapes: Layout['shapes'] = [2, 2.2, 2.4, 8].map((v, i) => ({ type: 'line' as const, xref: 'x' as const, x0: v, x1: v, y0: 0, y1: 1, yref: 'paper' as const, name: `at ${v}`, showlegend: true, legendx: v, line: { color: ['#e6550d', '#31a354', '#756bb1', '#636363'][i], width: 2 } }))
    const layout: Layout = { margin: { t: 10, b: 30, l: 40, r: 20 }, shapes, legend: { placement: 'x', poles: 'bent' } }
    const data = [line('a', { x: [0, 10], showlegend: false })]
    const full = scene(data, { ...layout, xaxis: { range: [0, 10] } })
    const zoomed = (opts: Partial<LayoutSceneOpts>) => scene(data, { ...layout, xaxis: { range: [5, 10] } }, opts)
    const [fresh, kept] = [zoomed({}), zoomed({ legendStripTiers: full.legend!.tiers, legendStripBand: full.legend!.band })]
    const bends = (s: Scene) => s.legend!.items.map(i => [i.name, i.pole && (i.pole.bend ? 'bent' : 'straight')])
    expect([full, fresh, kept].map(s => [bends(s), s.legend!.tiers, s.legend!.band, r2(s.plot.y)])).toEqual([
      // (the first over its x; the next two dropping past it, across to theirs, in two lanes)
      [[['at 2', 'straight'], ['at 2.2', 'bent'], ['at 2.4', 'bent'], ['at 8', 'straight']], 1, 8, r2(full.plot.y)],
      [[['at 8', 'straight']], 1, 0, r2(fresh.plot.y)],
      [[['at 8', 'straight']], 1, 8, r2(full.plot.y)],
    ])
    expect(fresh.plot.y < full.plot.y).toBe(true)
    // (down from its item to its lane, across to its x, then down to the plot)
    const pole = full.legend!.items[1].pole!
    expect([pole.y1 < pole.bend!.y, pole.bend!.y < pole.y2, r2(pole.y2), r2(pole.bend!.x)]).toEqual([true, true, r2(full.plot.y), r2(full.plot.x + full.plot.width * 0.22)])
  })

  it("in a scene, held (`legendStripTiers` / `legendStripBand`): the band takes the height the rows don't, so the plot stays put; `minlanes` reserves lanes", () => {
    const shapes: Layout['shapes'] = [2, 2.2, 2.4, 8].map(v => ({ type: 'line' as const, xref: 'x' as const, x0: v, x1: v, y0: 0, y1: 1, yref: 'paper' as const, name: `at ${v}`, showlegend: true, legendx: v }))
    const layout: Layout = { margin: { t: 10, b: 30, l: 40, r: 20 }, shapes, legend: { placement: 'x', poles: 'bent' }, xaxis: { range: [0, 10] } }
    const data = [line('a', { x: [0, 10], showlegend: false })]
    const [full, held, reserved] = [
      scene(data, layout),
      scene(data, layout, { legendStripTiers: 2, legendStripBand: 0 }),
      scene(data, { ...layout, legend: { ...layout.legend, minlanes: 3 } }),
    ]
    // (rows 19px: held at 2 rows and no band, the one row these need, and a band of the other's height; 3 lanes, 12px)
    expect([full, held, reserved].map(s => [s.legend!.tiers, s.legend!.band, r2(s.plot.y)])).toEqual([[1, 8, 48], [1, 19, 48 + 19 - 8], [1, 12, 48 + 4]])
  })

  it("where no run saves a row, the straight layout, unbent (here, the first item flipped and the second not, which the bent search's flips, from some x on, don't try)", () => {
    const items = [{ x: 100, width: 80, pole: flag }, { x: 140, width: 80, pole: flag }]
    const bounds = { lo: 0, hi: 200, gap: 10, start: 0, fromRight: false }
    const { slots, rows, band } = stripBent(items, bounds, 20)
    expect({ slots: placed(slots), rows, band }).toEqual({ slots: [[0, 25, 100, 'flip'], [0, 120, 140]], rows: 1, band: 0 })
  })
})
describe('`legendButtons`: buttons in place of the symbol', () => {
  const B = { count: 2, size: 16, toggles: true }

  it('a box legend: the buttons where the symbol was (4px apart), the text 5px past them; "Hide all" has none', () => {
    const s = scene([line('a'), line('b')], { showlegend: true, legend: { showall: true } }, { legendButtons: B })
    const [a] = s.legend!.items
    expect({
      a: { xs: a.buttons!.xs.map(x => x - a.x), y: a.buttons!.y - a.y, size: a.buttons!.size, color: a.buttons!.color, text: a.text.x - a.x, line: a.line },
      items: s.legend!.items.map(i => [i.name, i.buttons === null]),
    }).toEqual({
      a: { xs: [5, 25], y: -8, size: 16, color: '#1f77b4', text: 5 + 36 + 5, line: null },
      items: [['a', false], ['b', false], ['Hide all', true]],
    })
  })

  it('"Hide all" only when a button toggles (or the layout does); rows as tall as the buttons, plus 3px', () => {
    const names = (opts: Partial<LayoutSceneOpts>) => scene([line('a')], { showlegend: true, legend: { showall: true } }, opts).legend!.items.map(i => i.name)
    expect([names({ legendButtons: { ...B, toggles: false } }), names({ legendButtons: B })]).toEqual([['a'], ['a', 'Hide all']])
    const [a] = scene([line('a')], { showlegend: true }, { legendButtons: { count: 1, size: 24, toggles: false } }).legend!.items
    expect(a.height).toEqual(27)
  })

  it("the strip: each pole down from the first button's middle; flipped (near the right end), the buttons mirrored, the first on the pole", () => {
    const shapes: Layout['shapes'] = [2, 9.8].map((v, i) => ({ type: 'line' as const, xref: 'x' as const, x0: v, x1: v, y0: 0, y1: 1, yref: 'paper' as const, name: `at ${v}`, showlegend: true, legendx: v, line: { color: ['#e6550d', '#31a354'][i], width: 2 } }))
    const s = scene([line('a', { x: [0, 10], showlegend: false })], { margin: { t: 10, b: 30, l: 40, r: 20 }, xaxis: { range: [0, 10] }, shapes, legend: { placement: 'x' } }, { legendButtons: B })
    expect(s.legend!.items.map(i => ({
      name: i.name,
      flipped: i.flipped !== null,
      // (each button's left edge from the pole, and the text's left / right from it)
      xs: i.buttons!.xs.map(x => r2(x - i.pole!.x)),
      text: r2(i.text.x - i.pole!.x),
      color: [i.buttons!.color, i.pole!.color],
      poleTop: r2(i.pole!.y1 - i.buttons!.y),
    }))).toEqual([
      { name: 'at 2', flipped: false, xs: [-8, 12], text: 33, color: ['#e6550d', '#e6550d'], poleTop: 16 },
      // ('at 9.8': 6 characters at 6px, then 5px to the second button, then 4 to the first, on the pole)
      { name: 'at 9.8', flipped: true, xs: [-8, -28], text: -28 - 5 - 36, color: ['#31a354', '#31a354'], poleTop: 16 },
    ])
  })
})
