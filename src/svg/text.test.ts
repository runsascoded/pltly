import { describe, expect, it } from 'vitest'
import { lineRuns, measureLine, splitLines, textBox } from './text'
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
})

describe('measureLine / textBox', () => {
  it('measures bold runs with the bold font', () => {
    expect(measureLine('ab', font, measure).width).toBe(12)
    expect(measureLine('ab<b>cd</b>', font, measure).width).toBe(26)
  })

  it('measures span runs in their font; a line is as tall as its tallest run', () => {
    expect(measureLine('ab<span style="font-size: 20px">cd</span>', font, measure)).toEqual({ width: 12 + 24, height: 20, ascent: 20, descent: 6 })
  })

  it('spans the widest line, and every line', () => {
    expect(textBox('ab<br><b>cd</b>', font, measure)).toEqual({ width: 14, height: 26, ascent: 10, lines: ['ab', '<b>cd</b>'] })
  })
})
