import { describe, expect, it } from 'vitest'
import { barText, barTextBox, clearOfLines, keptWithin, uniformBarTexts, type BarText, type BarTextArgs } from './barText'
import type { MeasureText } from './legend'
import type { BarTrace } from './schema'

/** 6px per char; lines 10 up, 3 down. */
const measure: MeasureText = text => ({ width: text.length * 6, height: 13, ascent: 10, descent: 3 })
const font = { family: 'Arial', size: 10, color: '#444' }

/** A 40px-wide vertical bar, 100px tall, standing on y = 200. */
const bar: BarTextArgs = {
  i: 0,
  box: { x0: 100, x1: 140, y0: 200, y1: 100 },
  isHorizontal: false,
  isBlank: false,
  outmost: true,
  barColor: '#1f77b4',
  labels: () => ({ pos: 'Jan', size: '1,234' }),
  pos: 0,
  size: 1234,
}
const label = (t: Partial<BarTrace>, args: Partial<BarTextArgs> = {}) =>
  barText({ type: 'bar', x: ['Jan'], y: [1234], text: 'abcd', ...t }, { ...bar, ...args }, font, measure)
const placed = (t: Partial<BarTrace>, args: Partial<BarTextArgs> = {}) => {
  const r = label(t, args)
  // the label's center, after the transform
  return r && { position: r.position, x: r.x + r.scale * r.cx, y: r.y + r.scale * r.cy, scale: r.scale, angle: r.angle }
}
const short = { box: { ...bar.box, y1: 190 } }
/** Without float residue (a turned label's size has `cos(90°)` in it). */
const round6 = (v: number) => Math.round(v * 1e6) / 1e6

describe('barText: placement', () => {
  it("`scaledPad` (`layout.bartextpad: 'scaled'`): a label turned in a thin bar fills all but a tenth on each side", () => {
    // 11px wide: plotly's 3px pads leave 5px for the 13px-high line; a tenth leaves 8.8px
    const thin = { box: { x0: 100, x1: 111, y0: 200, y1: 100 } }
    const scale = (args: Partial<BarTextArgs>) => { const r = placed({ text: '707', textposition: 'inside' }, { ...thin, ...args }); return r && [r.angle, round6(r.scale)] }
    expect([scale({}), scale({ scaledPad: true })]).toEqual([[90, round6(5 / 13)], [90, round6((11 - 2 * 1.1) / 13)]])
    // 30px or more across: plotly's 3px
    expect(placed({ text: 'abcdefghij' }, { scaledPad: true })).toEqual(placed({ text: 'abcdefghij' }))
  })

  it("`scaledPad` fits a label's glyphs, when the measure gives them, not its line", () => {
    // digits reach 7px above the baseline, none below; the line is 13px
    const inked: MeasureText = text => ({ ...measure(text, { family: 'Arial', size: 10 }), inkAscent: 7, inkDescent: 0 })
    const thin = { ...bar, box: { x0: 100, x1: 111, y0: 200, y1: 100 } }
    const fit = (scaledPad: boolean) => {
      const r = barText({ type: 'bar', x: ['Jan'], y: [1234], text: '707', textposition: 'inside' }, { ...thin, scaledPad }, font, inked)!
      return [r.angle, round6(r.scale), r.cy]
    }
    // 8.8px across for 7px of glyphs: no shrinking, centered on the glyphs (3.5px above the baseline)
    expect([fit(false), fit(true)]).toEqual([[90, round6(5 / 13), 6.5 - 10], [90, 1, 3.5 - 7]])
  })

  it("`'auto'`: inside at the end if it fits, else outside", () => {
    expect(placed({})).toEqual({ position: 'inside', x: 120, y: 109.5, scale: 1, angle: 0 })
    expect(placed({}, short)).toEqual({ position: 'outside', x: 120, y: 180.5, scale: 1, angle: 0 })
  })

  it('inside: turned 90° when only that fits, else shrunk', () => {
    expect(placed({ text: 'abcdefghij' })).toEqual({ position: 'inside', x: 120, y: 133, scale: 1, angle: 90 })
    expect(placed({ text: 'abcdefghij', textangle: 0 })).toEqual({ position: 'inside', x: 120, y: 103 + 13 * 34 / 60 / 2, scale: 34 / 60, angle: 0 })
    expect(placed({ text: 'abcdefghij', textangle: 0, constraintext: 'none' })).toEqual({ position: 'inside', x: 120, y: 109.5, scale: 1, angle: 0 })
  })

  it("`autoAngle: -90` (`layout.barautoangle`): a label `'auto'` turns reads bottom to top, in the same place; others as they were", () => {
    expect(placed({ text: 'abcdefghij' }, { autoAngle: -90 })).toEqual({ position: 'inside', x: 120, y: 133, scale: 1, angle: -90 })
    expect([placed({}, { autoAngle: -90 }), placed({ text: 'abcdefghij', textangle: 45 }, { autoAngle: -90 })]).toEqual([placed({}), placed({ text: 'abcdefghij', textangle: 45 })])
  })

  it('`insidetextanchor`', () => {
    expect([placed({ insidetextanchor: 'start' })?.y, placed({ insidetextanchor: 'middle' })?.y]).toEqual([190.5, 150])
  })

  it("`'outside'`: past the bar's end, shrunk to its width; below a negative bar", () => {
    expect(placed({ textposition: 'outside' })).toEqual({ position: 'outside', x: 120, y: 90.5, scale: 1, angle: 0 })
    expect(placed({ textposition: 'outside', text: 'abcdefghij' })?.scale).toBe(40 / 60)
    expect(placed({ textposition: 'outside' }, { box: { ...bar.box, y0: 100, y1: 200 } })?.y).toBe(209.5)
  })

  it('`uniformBarTexts` keeps the edge by the end of the bar in place, or the center', () => {
    const edges = (t: Partial<BarTrace>, side: 1 | -1 | 0) => {
      const before = label(t)!
      const [[after]] = uniformBarTexts([[before, { ...before, font: { ...before.font, size: 5 } }]], { mode: 'hide' })
      const edge = (l: BarText) => l.y + l.scale * (l.cy + side * 13 / 2)
      return [before.scale, after.scale * before.font.size, edge(after) - edge(before)]
    }
    expect([edges({}, -1), edges({ textposition: 'outside' }, 1), edges({ insidetextanchor: 'middle' }, 0)]).toEqual([[1, 5, 0], [1, 5, 0], [1, 5, 0]])
  })

  it('horizontal bars', () => {
    const box = { x0: 100, x1: 200, y0: 60, y1: 40 }
    expect(placed({}, { isHorizontal: true, box })).toEqual({ position: 'inside', x: 185, y: 50, scale: 1, angle: 0 })
    expect(placed({ textposition: 'outside' }, { isHorizontal: true, box })).toEqual({ position: 'outside', x: 215, y: 50, scale: 1, angle: 0 })
  })

  it('a bar with others stacked on it labels inside', () => {
    expect(placed({ textposition: 'outside' }, { outmost: false })?.position).toBe('inside')
  })

  it("blank bars: only `'outside'` labels", () => {
    const blank = { isBlank: true, box: { ...bar.box, y1: 200 } }
    expect([placed({}, blank), placed({ textposition: 'inside' }, blank)]).toEqual([null, null])
    expect(placed({ textposition: 'outside' }, blank)).toEqual({ position: 'outside', x: 120, y: 190.5, scale: 1, angle: 0 })
  })
})

describe("`constraintextto: 'position'`: outside labels as wide as their position, less 3px", () => {
  /** The 40px bar in a 100px position, on a plot from x = 50 to 450 */
  const room = { width: 100, lo: 50, hi: 450 }
  const scale = (t: Partial<BarTrace>, args: Partial<BarTextArgs> = {}) => { const r = label({ textposition: 'outside', ...t }, { room, ...args }); return r && round6(r.scale) }

  it("fits 97px, not the bar's 40: full size where that fits, shrunk to it where it doesn't", () => {
    // 60px, and 120px
    expect([
      scale({ text: 'abcdefghij' }),
      scale({ text: 'abcdefghij', constraintextto: 'position' }),
      scale({ text: 'abcdefghijklmnopqrst' }),
      scale({ text: 'abcdefghijklmnopqrst', constraintextto: 'position' }),
    ]).toEqual([round6(40 / 60), 1, round6(40 / 120), round6(97 / 120)])
  })

  it("only where `constraintext` constrains outside labels; inside ones fit their bar as ever; without a `room`, the bar's", () => {
    const wide = { text: 'abcdefghijklmnopqrst', constraintextto: 'position' as const }
    expect([
      scale({ ...wide, constraintext: 'outside' }),
      scale({ ...wide, constraintext: 'none' }),
      scale({ ...wide, constraintext: 'inside' }),
      scale(wide, { room: undefined }),
      scale({ ...wide, textposition: 'inside', textangle: 0 }),
      scale({ ...wide, textposition: 'inside', textangle: 0, constraintextto: undefined }),
    ]).toEqual([round6(97 / 120), 1, 1, round6(40 / 120), round6(34 / 120), round6(34 / 120)])
  })

  it("a turned label fits by its width across the position axis; a position narrower than its bar is the bar's", () => {
    // (turned, 13px across, on a 4px bar in a 10px position)
    const thin = { box: { ...bar.box, x1: 104 } }
    expect([
      scale({ text: 'abcdefghij', constraintextto: 'position', textangle: -90 }, { ...thin, room: { ...room, width: 10 } }),
      scale({ text: 'abcdefghij', constraintextto: 'position' }, { room: { ...room, width: 20 } }),
    ]).toEqual([round6(7 / 13), round6(40 / 60)])
  })

  it('horizontal bars: across their height', () => {
    // 13px high, on a 5px bar in a 12px position
    const box = { x0: 100, x1: 200, y0: 45, y1: 40 }
    expect(scale({ constraintextto: 'position' }, { isHorizontal: true, box, room: { width: 12, lo: 0, hi: 300 } })).toEqual(round6(9 / 13))
  })

  it("`keptWithin`: if a label runs past the plot's end, the trace's labels shift in together, as far as the other end allows", () => {
    /** 60px labels ("abcdefghij") over 40px bars from each of `x0s` */
    const kept = (x0s: number[], args: Partial<BarTextArgs> = {}, text = 'abcdefghij') => keptWithin(x0s.map(x0 =>
      label({ textposition: 'outside', constraintextto: 'position', text }, { room, box: { ...bar.box, x0, x1: x0 + 40 }, ...args })!,
    )).map(t => { const b = barTextBox(t); return [b.left, b.right, round6(t.scale)] })
    expect([
      // the first from 30: all 20px right
      kept([40, 140, 240]),
      // the last to 470: all 20px left
      kept([320, 420]),
      // inside: as they were; a bar off the plot (its label's middle at 20): its label too, clipped with it
      kept([100, 200]),
      kept([0, 100]),
    ]).toEqual([
      [[50, 110, 1], [150, 210, 1], [250, 310, 1]],
      [[290, 350, 1], [390, 450, 1]],
      [[90, 150, 1], [190, 250, 1]],
      [[-10, 50, 1], [90, 150, 1]],
    ])
  })

  it("`keptWithin`: what a shift can't fix (both ends full) slides in as far as its neighbor's label leaves room, less 3px, then shrinks, alone", () => {
    const kept = (x0s: number[], args: Partial<BarTextArgs> = {}, text = 'abcdefghij') => keptWithin(x0s.map(x0 =>
      label({ textposition: 'outside', constraintextto: 'position', text }, { room, box: { ...bar.box, x0, x1: x0 + 40 }, ...args })!,
    )).map(t => { const b = barTextBox(t); return [b.left, b.right, round6(t.scale)] })
    expect([
      // the last ends at the plot's: the first slides to 50, 23px short of its neighbor
      kept([40, 160, 400]),
      // its neighbor's from 90: 37px, from 50 to 87
      kept([40, 100, 400]),
      // 30 chars, shrunk to 97px, on a 90px plot: to 90px
      kept([200], { room: { width: 100, lo: 200, hi: 290 } }, 'abcdefghijklmnopqrstuvwxyzabcd'),
    ]).toEqual([
      [[50, 110, 1], [150, 210, 1], [390, 450, 1]],
      [[50, 87, round6(37 / 60)], [90, 150, 1], [390, 450, 1]],
      [[200, 290, round6(90 / 180)]],
    ])
  })

  it('`keptWithin`: only `within` labels; horizontal bars along y', () => {
    const t = label({ textposition: 'outside', constraintextto: 'position' }, { room })!
    const plain = label({ textposition: 'outside' }, { room, box: { ...bar.box, x0: 40, x1: 80 } })!
    expect([keptWithin([t])[0] === t, keptWithin([plain])[0] === plain, plain.within, t.within]).toEqual([true, true, undefined, { axis: 'x', lo: 50, hi: 450 }])
    // 13px high, centered at y = 5
    const h = label({ textposition: 'outside', constraintextto: 'position' }, { isHorizontal: true, box: { x0: 100, x1: 200, y0: 10, y1: 0 }, room: { width: 30, lo: 0, hi: 300 } })!
    expect([h.within, barTextBox(keptWithin([h])[0]).top]).toEqual([{ axis: 'y', lo: 0, hi: 300 }, 0])
  })

  it("with `uniformtext` `scope: 'trace'`, a trace's labels share the smallest size any needs", () => {
    // (10px bars, 30px positions)
    const at = (text: string) => label({ textposition: 'outside', constraintextto: 'position', text }, { box: { ...bar.box, x1: 110 }, room: { ...room, width: 30 } })!
    const [texts] = uniformBarTexts([[at('9.8M'), at('10.3M'), at('ab')]], { mode: 'show', scope: 'trace' })
    // 24, 30 and 12px in 27: only "10.3M" shrinks alone; with `uniformtext`, all to 27/30 of 10px
    expect([[at('9.8M'), at('10.3M'), at('ab')].map(t => round6(t.scale)), texts.map(t => round6(t.scale * t.font.size))]).toEqual([
      [1, 0.9, 1],
      [9, 9, 9],
    ])
  })
})

describe('`clearOfLines` (`layout.groupmeans`): outside labels lift past lines that run through them', () => {
  /** "abcd" over the bar (24 × 13px, from y = 84 to 97: 3px over its top, at 100), as moved */
  const lifted = (lines: Parameters<typeof clearOfLines>[1], t: Partial<BarTrace> = {}, args: Partial<BarTextArgs> = {}) => {
    const [moved] = clearOfLines([label({ textposition: 'outside', ...t }, args)!], lines, !!args.isHorizontal, 4)
    const b = barTextBox(moved)
    return [b.left, b.right, b.top, b.bottom]
  }
  const flat = (s: number, p0 = 90, p1 = 150) => ({ p0, s0: s, p1, s1: s })
  it("a line through it, or within `clearance` (4px) of it: the label's bottom goes 4px over it; others stay", () => {
    expect([
      lifted([]),
      lifted([flat(85)]),
      lifted([flat(94)]),
      // (2px under it; 4px over it)
      lifted([flat(99)]),
      lifted([flat(80)]),
      // (not across it)
      lifted([flat(85, 0, 90)]),
    ]).toEqual([
      [108, 132, 84, 97],
      [108, 132, 68, 81],
      [108, 132, 77, 90],
      [108, 132, 82, 95],
      [108, 132, 84, 97],
      [108, 132, 84, 97],
    ])
  })
  it('past each line in turn; a slanted one by its highest point over the label; below a negative bar, down', () => {
    expect([
      lifted([flat(85), flat(70)]),
      // (82 over the label's right end)
      lifted([{ p0: 100, s0: 90, p1: 140, s1: 80 }]),
      // (from 203 under the bar's end, at 200)
      lifted([flat(205)], {}, { box: { ...bar.box, y0: 100, y1: 200 } }),
      // (inside labels: as they are)
      lifted([flat(110)], { textposition: 'inside' }),
    ]).toEqual([
      [108, 132, 53, 66],
      [108, 132, 65, 78],
      [108, 132, 209, 222],
      [108, 132, 103, 116],
    ])
  })
  it('horizontal bars: rightward', () => {
    // "abcd" from x = 203 to 227, over y 40–60; a line at x = 210, across y 30–70
    expect(lifted([{ p0: 30, s0: 210, p1: 70, s1: 210 }], {}, { isHorizontal: true, box: { x0: 100, x1: 200, y0: 60, y1: 40 } })).toEqual([214, 238, 43.5, 56.5])
  })
})

describe('barText: text and font', () => {
  const lines = (t: Partial<BarTrace>, i = 0) => label({ textposition: 'outside', ...t }, { i })?.lines ?? null

  it('`text`: one for all bars, or per bar; numbers as they are; empty ones are skipped', () => {
    expect(lines({ text: 'x' }, 3)).toEqual(['x'])
    const text = ['a', 0, null, '', 1234.5]
    expect(text.map((_, i) => lines({ text }, i))).toEqual([['a'], ['0'], null, null, ['1234.5']])
  })

  it('`texttemplate`: raw values for formats, axis-formatted ones otherwise', () => {
    expect(lines({ texttemplate: '%{x} %{y} %{y:.2s}<br>%{label} %{value} %{text} %{customdata[0]}', text: 'T', customdata: [['c']] }))
      .toEqual(['Jan 1,234 1.2k', 'Jan 1,234 T c'])
  })

  it("`texttemplate` takes a `text` array's elements as they are, and falls back to \"-\" for a missing one or an empty string for all", () => {
    const text = ['a', '', 0, null]
    expect([0, 1, 2, 3, 4].map(i => lines({ texttemplate: '%{text}', text }, i))).toEqual([['a'], null, ['0'], ['null'], ['-']])
    expect(lines({ texttemplate: '%{text}', text: '' })).toEqual(['-'])
  })

  it('color: inside, by contrast with the bar; outside, the layout font; `textfont` over both', () => {
    const color = (t: Partial<BarTrace>, args = {}) => label(t, args)?.font.color
    expect([
      color({}),
      color({}, { barColor: '#fd6' }),
      color({ textposition: 'outside' }),
      color({ textfont: { color: ['red', 'blue'] } }, { i: 1 }),
      color({ textfont: { color: ['red'] } }, { i: 1 }),
    ]).toEqual(['#fff', '#444', '#444', 'blue', '#fff'])
  })
})
