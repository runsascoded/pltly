import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { fontMeasureText } from './fontMeasure'

// built by `scripts/test-fonts.py`
const file = (name: string) => new Uint8Array(readFileSync(new URL(`./fixtures/${name}.ttf`, import.meta.url)))
const inter = (weight: number) => ({ family: 'Inter', weight, data: file(`Inter-${weight}`) })
const TINY = { kern: { family: 'Tiny', data: file('Tiny-kern') }, gpos: { family: 'Tiny', data: file('Tiny-gpos') } }

describe('fontMeasureText', () => {
  const measure = fontMeasureText([inter(400), inter(600)])
  const at = (text: string, size: number, weight?: 'bold') => {
    const { width, height, ascent, descent } = measure(text, { family: 'Inter', size, weight })
    return [width, height, ascent, descent]
  }

  it('widths with kerning, and the line, as opentype.js measures them', () => {
    expect(at('Rides', 12)).toEqual([31.306640625, 12, 11.625, 2.89453125])
    expect(at('Rides', 12, 'bold')).toEqual([32.14453125, 12, 11.625, 2.89453125])
    expect(['A', 'V', 'AV'].map(t => at(t, 10))).toEqual([
      [6.8994140625, 10, 9.6875, 2.412109375],
      [6.8994140625, 10, 9.6875, 2.412109375],
      [13.115234375, 10, 9.6875, 2.412109375],
    ])
    expect([at('To', 100)[0], at('T,', 100, 'bold')[0], at('1.5M', 11)[0], at('', 10)[0]]).toEqual([116.69921875, 94.53125, 23.94970703125, 0])
  })

  it("how far the glyphs reach above and below the baseline (`glyf` bounds, as fontTools reads them)", () => {
    const ink = (text: string) => { const { inkAscent, inkDescent } = measure(text, { family: 'Inter', size: 2048 }); return [inkAscent, inkDescent] }
    // at 2048px, font units: digits' tops at 1510, the 0's overshoot 20 below; the comma to 359 below
    expect(['707', '1,234', 'gy', 'Rides', ' '].map(ink)).toEqual([[1510, 20], [1510, 359], [1132, 442], [1539, 24], [0, 0]])
  })

  it('a missing character is as wide as `.notdef`', () => {
    // Inter's is 1344 units of 2048
    expect([at('漢', 2048)[0], at('😀', 2048)[0]]).toEqual([1344, 1344])
  })

  /** Widths at 1000px in the tiny fonts: A 600, V 620, T 580, o 500, e 510, `.notdef` 450. */
  const tiny = (font: keyof typeof TINY) => {
    const m = fontMeasureText([TINY[font]])
    return (text: string) => m(text, { family: 'Tiny', size: 1000 }).width
  }

  it('the `kern` table, and characters past U+FFFF', () => {
    const width = tiny('kern')
    expect(['AV', 'VA', 'To', 'Te', 'ATo', '😀A', 'x'].map(width)).toEqual([600 + 620 - 70, 620 + 600 - 65, 580 + 500 - 110, 580 + 510, 600 + 580 + 500 - 110, 1000 + 600, 450])
  })

  it('GPOS pairs, by glyph before by class', () => {
    const width = tiny('gpos')
    expect(['AV', 'VA', 'To', 'Te', 'Vo', 'oT'].map(width)).toEqual([600 + 620 - 70, 620 + 600, 580 + 500 - 110, 580 + 510 - 90, 620 + 500 - 40, 500 + 580])
  })

  it("the line is `hhea`'s, or the typographic one if the font says to use it", () => {
    const line = (font: keyof typeof TINY) => { const { ascent, descent } = fontMeasureText([TINY[font]])('A', { family: 'Tiny', size: 1000 }); return [ascent, descent] }
    expect([line('gpos'), line('kern')]).toEqual([[800, 200], [900, 300]])
  })

  it("the first of the text's families with a file, else the first file's", () => {
    const m = fontMeasureText([TINY.gpos, inter(400)])
    const widths = ['Tiny', '"Open Sans", \'Inter\', sans-serif', 'inter', 'Arial, sans-serif'].map(family => m('A', { family, size: 1000 }).width)
    const inInter = 1000 * 0.68994140625
    expect(widths).toEqual([600, inInter, inInter, 600])
  })

  it("weights in CSS's order", () => {
    // each face a different font, to tell them apart by the width of "A"
    const pick = (weights: [number, number]) => {
      const m = fontMeasureText([{ family: 'F', weight: weights[0], data: TINY.gpos.data }, { family: 'F', weight: weights[1], data: inter(400).data }])
      return [undefined, 'bold' as const].map(weight => weights[m('A', { family: 'F', size: 1000, weight }).width === 600 ? 0 : 1])
    }
    expect(([[400, 600], [600, 400], [700, 900], [300, 500], [300, 600], [500, 400]] as [number, number][]).map(pick)).toEqual([
      [400, 600], [400, 600], [700, 700], [500, 500], [300, 600], [400, 500],
    ])
  })

  it('rejects what it cannot read', () => {
    expect(() => fontMeasureText([])).toThrow('pltly/svg: `fontMeasureText` needs a font file')
    expect(() => fontMeasureText([{ family: 'W', data: new TextEncoder().encode('wOF2, not an sfnt') }])).toThrow('pltly/svg: not a TTF or OTF font (it starts with "wOF2")')
  })
})
