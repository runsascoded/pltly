import { describe, expect, it } from 'vitest'
import { convertEntities, lineRuns, measureLine, splitLines, textBox } from './text'
import type { MeasureText } from './legend'

/** 6px per char, 7px bold, at 10px (and in proportion). */
const measure: MeasureText = (text, font) => ({ width: text.length * (font.weight ? 7 : 6) * font.size / 10, height: font.size, ascent: font.size, descent: 0.3 * font.size })
const font = { family: 'Arial', size: 10 }

describe('splitLines / lineRuns', () => {
  it('splits on `<br>`, `<br/>` and `<BR />`', () => {
    expect(splitLines('a<br>b<br/>c<BR />')).toEqual(['a', 'b', 'c', ''])
    expect(splitLines('')).toEqual([''])
  })

  it('balances bold within each line', () => {
    expect(splitLines('x <b>12</b> y')).toEqual(['x <b>12</b> y'])
    expect(splitLines('a<b>b<br>c</b>d')).toEqual(['a<b>b</b>', '<b>c</b>d'])
    expect(splitLines('<b>unclosed')).toEqual(['<b>unclosed</b>'])
    expect(splitLines('<b></b>')).toEqual([''])
  })

  it('carries `<span style>` across lines, as plotly does', () => {
    expect(splitLines('Title<br><span style="font-size: 15px; color: #666">a<br>b</span> c')).toEqual([
      'Title',
      '<span style="font-size: 15px; color: #666">a</span>',
      '<span style="font-size: 15px; color: #666">b</span> c',
    ])
    expect(splitLines('<span style="color: red"><b>x</b>y</span>')).toEqual(['<span style="color: red"><b>x</b></span><span style="color: red">y</span>'])
  })

  it('leaves other text alone', () => {
    expect(splitLines('a < b > c')).toEqual(['a < b > c'])
  })

  it('splits a line into runs', () => {
    expect(lineRuns('x <b>12</b> y')).toEqual([{ text: 'x ', bold: false }, { text: '12', bold: true }, { text: ' y', bold: false }])
    expect(lineRuns('plain')).toEqual([{ text: 'plain', bold: false }])
  })

  it('styles runs from `<span style>`: `font-size` (px), `color`, `font-weight`, `font-family`', () => {
    expect(lineRuns(`a<span style="font-size: 15px; color: #666">b<b>c</b></span><span style='font-weight: 700; font-family: Courier'>d</span><span>e</span>`)).toEqual([
      { text: 'a', bold: false },
      { text: 'b', bold: false, size: 15, color: '#666' },
      { text: 'c', bold: true, size: 15, color: '#666' },
      { text: 'd', bold: true, family: 'Courier' },
      { text: 'e', bold: false },
    ])
  })

  it('reads `<sup>` / `<sub>`, carried across lines as other tags', () => {
    expect(splitLines('1×10<sup>6</sup>')).toEqual(['1×10<sup>6</sup>'])
    expect(splitLines('a<sub>b<br>c</sub>d')).toEqual(['a<sub>b</sub>', '<sub>c</sub>d'])
    expect(lineRuns('10<sup>−2</sup> H<sub><b>2</b></sub>O')).toEqual([
      { text: '10', bold: false },
      { text: '−2', bold: false, shift: 'sup' },
      { text: ' H', bold: false },
      { text: '2', bold: true, shift: 'sub' },
      { text: 'O', bold: false },
    ])
  })
})

describe('measureLine / textBox', () => {
  it('measures bold runs with the bold font', () => {
    expect(measureLine('ab', font, measure).width).toBe(12)
    expect(measureLine('ab<b>cd</b>', font, measure).width).toBe(26)
  })

  it('measures span runs in their font; a line is as tall as its tallest run', () => {
    expect(measureLine('ab<span style="font-size: 20px">cd</span>', font, measure)).toEqual({ width: 12 + 24, height: 20, ascent: 20, descent: 6 })
  })

  it("measures `<sup>` / `<sub>` at 70% size, their reach above and below the baseline moved with them (plotly's dy: −0.6em, 0.3em of their size)", () => {
    // `<sup>` at 7px, up 4.2px: ascent 7 + 4.2, descent 2.1 − 4.2 (the line's: 10, 3)
    expect(measureLine('10<sup>−2</sup>', font, measure)).toEqual({ width: 12 + 8.4, height: 10, ascent: 11.2, descent: 3 })
    // `<sub>` at 7px, down 2.1px: ascent 7 − 2.1, descent 2.1 + 2.1
    expect(measureLine('H<sub>2</sub>O', font, measure)).toEqual({ width: 12 + 4.2, height: 10, ascent: 10, descent: 4.2 })
  })

  it('spans the widest line, and every line', () => {
    expect(textBox('ab<br><b>cd</b>', font, measure)).toEqual({ width: 14, height: 26, ascent: 10, lines: ['ab', '<b>cd</b>'] })
  })
})

describe('convertEntities', () => {
  it("decodes plotly's named entities and numeric ones; leaves the rest", () => {
    expect(convertEntities('n &lt; 10 &amp;&amp; m &gt; 2')).toBe('n < 10 && m > 2')
    expect(convertEntities('5&nbsp;&mu;m &times; 2 &plusmn; 1&deg;')).toBe('5\u00a0μm × 2 ± 1°')
    expect(convertEntities('&#946;&#x3b2;&#X3b2;&#x1F600;')).toBe('ββ&#X3b2;😀')
    expect(convertEntities('&copy; &LT; &#1114112; & amp; &amp')).toBe('&copy; &LT; &#1114112; & amp; &amp')
  })

  it('in runs and measurements, after the tags are read: an escaped tag stays text', () => {
    expect(lineRuns('<b>&lt;5</b> &lt;b&gt;x')).toEqual([{ text: '<5', bold: true }, { text: ' <b>x', bold: false }])
    expect([measureLine('&lt;b&gt;', font, measure).width, measureLine('<b>&amp;</b>', font, measure).width]).toEqual([18, 7])
  })
})
