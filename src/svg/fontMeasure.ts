/** Text measurement from font files, for laying out charts outside a browser (`layoutScene`'s `measureText`). */
import type { MeasureText } from './legend'
import { parseSfnt, type SfntFont } from './sfnt'

/** One font file: a family at one weight. */
export interface FontFile {
  family: string
  /** CSS weight (default 400). */
  weight?: number
  /** TTF or OTF (not WOFF). */
  data: ArrayBuffer | Uint8Array
}

/** How far `weight` is from being drawn for `bold` or normal text. CSS's order, which rasterizers follow: for
 *  normal, 400–500, then lighter, then heavier; for bold (700), heavier, then lighter. */
function weightRank(weight: number, bold: boolean): number {
  if (bold) return weight >= 700 ? weight : 2000 - weight
  return weight < 400 ? 1000 - weight : weight <= 500 ? weight : 1000 + weight
}

/**
 * A `MeasureText` from the font files the chart will be drawn with, so layout and drawing agree. Text is set in the
 * first of its CSS families that has a file here (else the first file's), at the closest weight, with kerning. No
 * ligatures or other substitutions, which numbers and Latin labels seldom have. A character the font lacks is as
 * wide as its "missing" glyph, though the rasterizer may draw it from another font: give it fonts that cover the text.
 */
export function fontMeasureText(files: readonly FontFile[]): MeasureText {
  if (!files.length) throw new Error('pltly/svg: `fontMeasureText` needs a font file')
  const faces = files.map(({ family, weight = 400, data }) => ({ family: family.toLowerCase(), weight, font: parseSfnt(data) }))
  const fonts = new Map<string, SfntFont>()
  const fontFor = (family: string, bold: boolean): SfntFont => {
    const key = `${bold}\u0000${family}`
    let font = fonts.get(key)
    if (!font) {
      const wanted = family.split(',').map(f => f.trim().replace(/^(['"])(.*)\1$/, '$2').toLowerCase())
      const name = wanted.find(f => faces.some(face => face.family === f)) ?? faces[0].family
      font = faces.filter(face => face.family === name).reduce((a, b) => weightRank(b.weight, bold) < weightRank(a.weight, bold) ? b : a).font
      fonts.set(key, font)
    }
    return font
  }
  const cache = new Map<SfntFont, Map<string, ReturnType<MeasureText>>>()
  return (text, { family, size, weight }) => {
    const font = fontFor(family, weight === 'bold')
    const measured = cache.get(font) ?? new Map<string, ReturnType<MeasureText>>()
    cache.set(font, measured)
    const key = `${size}\u0000${text}`
    let m = measured.get(key)
    if (!m) {
      const glyphs = Array.from(text, c => font.glyph(c.codePointAt(0)!))
      const units = glyphs.reduce((sum, g, i) => sum + font.advance(g) + (i + 1 < glyphs.length ? font.kern(g, glyphs[i + 1]) : 0), 0)
      const scale = size / font.unitsPerEm
      m = { width: units * scale, height: size, ascent: font.ascent * scale, descent: font.descent * scale, ...ink(font, glyphs, scale) }
      measured.set(key, m)
    }
    return m
  }
}

/** How far the glyphs' outlines reach above and below the baseline, as canvas' `actualBoundingBox*`. */
function ink(font: SfntFont, glyphs: number[], scale: number): { inkAscent: number, inkDescent: number } | {} {
  if (!font.bounds) return {}
  const boxes = glyphs.flatMap(g => font.bounds!(g) ?? [])
  if (!boxes.length) return { inkAscent: 0, inkDescent: 0 }
  return { inkAscent: Math.max(...boxes.map(b => b.yMax)) * scale, inkDescent: -Math.min(...boxes.map(b => b.yMin)) * scale }
}
