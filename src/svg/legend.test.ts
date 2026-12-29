import { describe, it, expect } from 'vitest'
import { showsLegend, type LegendEntry, type LegendItemSize, type LegendScene, type MeasureText } from './legend'
import { autoMargins } from './margins'
import { layoutScene } from './scene'
import type { Layout, Trace } from './schema'

/** Deterministic stub: every character is half an em wide. */
const measureText: MeasureText = (text, font) => ({ width: text.length * font.size / 2, height: font.size })
const scene = (data: Trace[], layout: Layout) => layoutScene(data, { width: 500, height: 300, ...layout }, { width: 500, height: 300, measureText })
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
