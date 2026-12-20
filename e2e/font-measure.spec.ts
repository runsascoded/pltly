/**
 * `fontMeasureText` (no browser) against Chrome's canvas, from the same font files: what a server lays a chart out
 * with, and what the page does.
 */
import { readFileSync } from 'node:fs'
import { test, expect, type Page } from '@playwright/test'
import { fontMeasureText } from '../src/svg/fontMeasure'

const SIZES = [10, 11, 12, 17, 100]
const LABELS = [
  'Rides', 'Jan 2024', "'24", 'Feb 28, 2021', '1.5M', '405k', '40%', '4.5%', '−45°', '12a – 3p', '$1,234.56', 'AVATAR', 'To: Yes', 'W. 4 St',
  'Tue, Wed', 'Type | Value', "L|'Jli", '(1 … 10)', '“Q” & ‘A’', 'Williamsburg Bridge', 'New York Penn Station', 'riders / day',
]
const FONTS = [
  { name: 'Inter-400', texts: LABELS },
  { name: 'Inter-600', texts: LABELS },
  { name: 'Tiny-kern', texts: ['AV', 'VA', 'To', 'Te', 'ATo', '😀A'] },
  { name: 'Tiny-gpos', texts: ['AV', 'VA', 'To', 'Te', 'Vo', 'oT'] },
]

/** Each text's width at each size, and the line's ascent and descent at 100px. */
interface Measured { widths: number[][], line: [number, number] }

const r3 = (x: number) => Math.round(x * 1000) / 1000

const inChrome = (page: Page, data: Buffer, texts: string[]): Promise<Measured> => page.evaluate(async ({ data, texts, sizes }) => {
  const face = new FontFace('Measured', Uint8Array.from(atob(data), c => c.charCodeAt(0)))
  document.fonts.add(await face.load())
  const ctx = document.createElement('canvas').getContext('2d')!
  const measure = (text: string, size: number) => {
    ctx.font = `${size}px Measured`
    ctx.textRendering = 'geometricPrecision'
    return ctx.measureText(text)
  }
  const { fontBoundingBoxAscent, fontBoundingBoxDescent } = measure('A', 100)
  return { widths: texts.map(t => sizes.map(s => measure(t, s).width)), line: [fontBoundingBoxAscent, fontBoundingBoxDescent] }
}, { data: data.toString('base64'), texts, sizes: SIZES })

for (const { name, texts } of FONTS) {
  test(`${name}: widths and line as Chrome measures them`, async ({ page }) => {
    const data = readFileSync(new URL(`../src/svg/fixtures/${name}.ttf`, import.meta.url))
    const measure = fontMeasureText([{ family: 'Measured', data }])
    const { ascent, descent } = measure('A', { family: 'Measured', size: 100 })
    const chrome = await inChrome(page, data, texts)
    expect(texts.map((text, i) => [text, ...chrome.widths[i].map(r3)])).toEqual(texts.map(text => [text, ...SIZES.map(size => r3(measure(text, { family: 'Measured', size }).width))]))
    // (Chrome rounds these)
    expect(chrome.line).toEqual([ascent, descent].map(v => Math.round(v!)))
  })
}
