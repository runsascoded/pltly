import { describe, expect, it } from 'vitest'
import { barText, uniformBarTexts, type BarText, type BarTextArgs } from './barText'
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
