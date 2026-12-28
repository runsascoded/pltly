import { describe, expect, it } from 'vitest'
import { layoutScene, type Scene } from './scene'
import type { AnnotationLayout, BarTrace, Layout, Trace } from './schema'
import type { MeasureText } from './legend'

const { max, min } = Math

/** 6px per char, ascent 10, descent 3: a line's box is 13px tall. */
const measureText: MeasureText = text => ({ width: text.length * 6, height: 12, ascent: 10, descent: 3 })
const LAYOUT: Layout = { width: 500, height: 300, margin: { l: 50, r: 50, t: 50, b: 50 }, showlegend: false, barmode: 'stack' }
const scene = (data: Trace[], layout: Layout = {}, strict = true): Scene =>
  layoutScene(data, { ...LAYOUT, ...layout }, { width: 500, height: 300, measureText, strict })

const label = { texttemplate: '%{x}', textposition: 'inside', textangle: 0 } as const
/** A: 3, 0, 2; B: 4, 5, 0. Stack `b` is B's alone, `c` A's. */
const ab = (b: Partial<BarTrace> = {}, a: Partial<BarTrace> = {}): Trace[] => [
  { type: 'bar', name: 'A', x: ['a', 'b', 'c'], y: [3, 0, 2], ...label, ...a },
  { type: 'bar', name: 'B', x: ['a', 'b', 'c'], y: [4, 5, 0], ...label, ...b },
]
/** Each total: its stack's index, and its text. */
const totals = (s: Scene) => s.stackTotals?.map(t => [t.k, t.text.lines.join('<br>')])
/** Each drawn trace's bar labels: the points'. */
const labels = (s: Scene) => s.bars.map(b => b.texts.map(t => t.i))
/** A trace's bar `i`, in pixels. */
const rect = (s: Scene, trace: number, i: number) => s.bars.find(b => b.trace === trace)!.rects.find(r => r.i === i)!

describe('`layout.stacktotals`', () => {
  it("each stack's total past its end; a stack's only segment's label goes", () => {
    const s = scene(ab(), { stacktotals: {} })
    expect(totals(s)).toEqual([[0, '7'], [1, '5'], [2, '2']])
    // `b` (B's alone) and `c` (A's) keep no label; `a`, both
    expect(labels(s)).toEqual([[0], [0]])
    expect(labels(scene(ab(), { stacktotals: { soletext: 'show' } }))).toEqual([[0, 2], [0, 1]])
    expect(labels(scene(ab()))).toEqual([[0, 2], [0, 1]])
    expect(scene(ab()).stackTotals).toBeUndefined()
    expect(scene(ab(), { stacktotals: { visible: false } }).stackTotals).toBeUndefined()
    // 3px over each stack's top, centered on it; the tallest's text reaches the plot area's top, as the autorange
    // leaves room for them
    const tops = [rect(s, 1, 0), rect(s, 1, 1), rect(s, 0, 2)]
    s.stackTotals!.forEach((t, k) => {
      expect(t.box.bottom).toBeCloseTo(tops[k].y - 3, 6)
      expect(t.box.bottom - t.box.top).toBeCloseTo(13, 6)
      // (bars' edges are each rounded to 0.01px)
      expect(t.text.x).toBeCloseTo(tops[k].x + tops[k].width / 2, 1)
      expect(t.text.y).toBeCloseTo(t.box.top + 10, 6)
    })
    expect(min(...s.stackTotals!.map(t => t.box.top))).toBeCloseTo(s.plot.y, 6)
    expect(s.yaxis.range[1]).toBeGreaterThan(scene(ab()).yaxis.range[1])
  })

  it('totals over the drawn traces: a hidden one leaves the sums, and the stacks keep their order', () => {
    const s = scene(ab({ visible: 'legendonly' }), { stacktotals: {} })
    // `b` (B's alone) has none; every stack is one segment, so A has no labels
    expect(totals(s)).toEqual([[0, '3'], [2, '2']])
    expect(labels(s)).toEqual([[]])
    // per-stack arrays follow every trace's positions: B's `d` stays the 4th stack while it's hidden
    const text = ['A', 'B', 'C', 'D']
    const d = (visible: BarTrace['visible']) => totals(scene(ab({ x: ['a', 'b', 'd'], y: [4, 5, 6], visible }), { stacktotals: { text } }))
    expect(d(true)).toEqual([[0, 'A'], [1, 'B'], [2, 'C'], [3, 'D']])
    expect(d('legendonly')).toEqual([[0, 'A'], [2, 'C']])
    // a `visible: false` trace's positions aren't stacks' (`z` would be the first)
    expect(totals(scene([{ type: 'bar', x: ['z', 'a'], y: [1, 1], visible: false }, ...ab()], { stacktotals: { text } }))).toEqual([[0, 'A'], [1, 'B'], [2, 'C']])
  })

  it("a total that isn't positive draws none", () => {
    const s = scene(ab({ y: [4, -5, 0] }), { barmode: 'relative', stacktotals: {} })
    expect(totals(s)).toEqual([[0, '7'], [2, '2']])
  })

  it('`texttemplate`, `text`, `font` (colors by stack), `pad`', () => {
    const s = scene(ab(), { stacktotals: { texttemplate: '%{total:.1f} in all', text: [null, 'five*'], font: { size: 10, family: 'Inter', color: ['red', null, 'blue'] }, pad: 6 } })
    expect(totals(s)).toEqual([[0, '7.0 in all'], [1, 'five*'], [2, '2.0 in all']])
    expect(s.stackTotals!.map(t => t.text.font)).toEqual([
      { family: 'Inter', size: 10, color: 'red' },
      { family: 'Inter', size: 10, color: s.font.color },
      { family: 'Inter', size: 10, color: 'blue' },
    ])
    expect(s.stackTotals![1].box.bottom).toBeCloseTo(rect(s, 1, 1).y - 6, 6)
    // one color for all, and the value axis's hover format for `%{total}`
    const big = scene(ab({ y: [4000, 5000, 0] }, { y: [3000, 0, 2500] }), { stacktotals: { font: { color: 'green' } } })
    expect(totals(big)).toEqual([[0, '7000'], [1, '5000'], [2, '2500']])
    expect(big.stackTotals!.map(t => t.text.font.color)).toEqual(['green', 'green', 'green'])
  })

  it('`barnorm`: totals of the values as given, over the full stacks', () => {
    const s = scene(ab(), { barnorm: 'percent', stacktotals: {} })
    expect(totals(s)).toEqual([[0, '7'], [1, '5'], [2, '2']])
    expect(new Set(s.stackTotals!.map(t => t.box.bottom)).size).toBe(1)
  })

  it('horizontal bars: totals past their right ends', () => {
    const s = scene(ab({ x: [4, 5, 0], y: ['a', 'b', 'c'], orientation: 'h' }, { x: [3, 0, 2], y: ['a', 'b', 'c'], orientation: 'h' }), { stacktotals: {} })
    expect(totals(s)).toEqual([[0, '7'], [1, '5'], [2, '2']])
    const ends = [rect(s, 1, 0), rect(s, 1, 1), rect(s, 0, 2)]
    s.stackTotals!.forEach((t, k) => {
      expect(t.box.left).toBeCloseTo(ends[k].x + ends[k].width + 3, 6)
      expect((t.box.top + t.box.bottom) / 2).toBeCloseTo(ends[k].y + ends[k].height / 2, 1)
    })
    // (inside the plot area: the bars' 5% padding leaves more room than the widest needs)
    expect(max(...s.stackTotals!.map(t => t.box.right))).toBeLessThan(s.plot.x + s.plot.width)
  })

  describe('`annotationoverlap: hide`', () => {
    /** Over stack `b`'s total. */
    const note = (priority: number): AnnotationLayout => ({ x: 'b', y: 5, text: 'NOTE', showarrow: false, yshift: 10, priority })
    const texts = (s: Scene) => ({ totals: totals(s), labels: labels(s), notes: s.annotations.map(a => a.i) })

    it("a total gives way by priority, and its stack's only segment's label comes back", () => {
      const hide: Layout = { annotationoverlap: 'hide', annotations: [note(10)] }
      // interest priorities 1 to 3: the note's 10 wins
      expect(texts(scene(ab(), { ...hide, stacktotals: {} }))).toEqual({ totals: [[0, '7'], [2, '2']], labels: [[0], [0, 1]], notes: [0] })
      // with bar labels in the pool too
      expect(texts(scene(ab(), { ...hide, bartextpriority: -1, stacktotals: {} }))).toEqual({ totals: [[0, '7'], [2, '2']], labels: [[0], [0, 1]], notes: [0] })
      // priorities by stack: `b`'s total wins
      expect(texts(scene(ab(), { ...hide, stacktotals: { priority: [0, 20, 0] } }))).toEqual({ totals: [[0, '7'], [1, '5'], [2, '2']], labels: [[0], [0]], notes: [] })
      // without `'hide'`, all three draw
      expect(texts(scene(ab(), { annotations: [note(10)], stacktotals: {} }))).toEqual({ totals: [[0, '7'], [1, '5'], [2, '2']], labels: [[0], [0]], notes: [0] })
    })

    it("a lone segment's label is weighed after its total, whatever its priority", () => {
      // over B's label at the top of stack `b`, which outranks it, but goes for the total, so it doesn't hide the note
      const inside: AnnotationLayout = { x: 'b', y: 5, text: 'NOTE', showarrow: false, yshift: -10, priority: 10 }
      const s = scene(ab(), { annotationoverlap: 'hide', annotations: [inside], bartextpriority: 100, stacktotals: {} })
      expect(texts(s)).toEqual({ totals: [[0, '7'], [1, '5'], [2, '2']], labels: [[0], [0]], notes: [0] })
      // with the total hidden by another note, the label is weighed at the total's priority (1), under the note
      expect(texts(scene(ab(), { annotationoverlap: 'hide', annotations: [inside, note(20)], bartextpriority: 100, stacktotals: {} }))).toEqual({ totals: [[0, '7'], [2, '2']], labels: [[0], [0]], notes: [0, 1] })
      // with no note over it, the label comes back where its total gave way
      expect(texts(scene(ab(), { annotationoverlap: 'hide', annotations: [note(20)], bartextpriority: 100, stacktotals: {} }))).toEqual({ totals: [[0, '7'], [2, '2']], labels: [[0], [0, 1]], notes: [0] })
    })

    it('totals hide each other, the more interesting staying', () => {
      // 12 stacks 33px apart, of about the same height, each total 4 digits (40px) wide at 10px a char: neighbors overlap
      const measure: MeasureText = text => ({ width: text.length * 10, height: 12, ascent: 10, descent: 3 })
      const y = [1001, 1002, 1003, 1009, 1004, 1005, 1006, 1007, 1008, 1000, 1001.5, 1010]
      const s = layoutScene([{ type: 'bar', x: y.map((_, i) => i), y }], { ...LAYOUT, annotationoverlap: 'hide', stacktotals: { texttemplate: '%{total:.0f}' } }, { width: 500, height: 300, measureText: measure })
      // `interestOrder`: the last (the max too), the min, the first, the peak at 3 (8 over its base), the peak at 8 and
      // trough at 4 (4 each; 8 is next to 9, 4 to 3), then the rest from the last back: 10, 7 (kept), 6, 5 (kept), 2, 1
      expect(totals(s)).toEqual([[0, '1001'], [3, '1009'], [5, '1005'], [7, '1007'], [9, '1000'], [11, '1010']])
    })
  })

  it('only along stacks, and not on a log value axis', () => {
    const msg = (layout: Layout) => { try { scene(ab(), layout); return 'no error' } catch (e) { return `${(e as Error).name}: ${(e as Error).message}` } }
    expect(msg({ barmode: 'group', stacktotals: {} })).toBe("UnsupportedFeatureError: layout.stacktotals (with `barmode: 'group'`)")
    expect(msg({ yaxis: { type: 'log' }, stacktotals: {} })).toBe('UnsupportedFeatureError: layout.stacktotals (on a log value axis)')
    expect(scene(ab(), { barmode: 'group', stacktotals: {} }, false).stackTotals).toBeUndefined()
  })
})
