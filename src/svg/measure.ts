/**
 * Text measurement for legend, hover-label, tick-label and title layout. plotly measures text with `Drawing.bBox` (the text's
 * `getBoundingClientRect` in a hidden tester `<svg>`, `components/drawing/index.ts#bBox`); we use a
 * canvas 2D context's `measureText` with the same font, which agrees with it to within sub-pixel
 * shaping/rounding differences.
 */
import type { MeasureText } from './legend'

const cache = new Map<string, ReturnType<MeasureText>>()
let ctx: CanvasRenderingContext2D | null = null

/** Canvas `measureText` (browser only), cached by font + text. `height` is `size` (plotly sizes
 *  legend rows from the font size); `ascent`/`descent` are the font's (`fontBoundingBox*`), which is
 *  what an SVG `<text>`'s bounding box spans per line (plotly measures hover labels that way). */
export const canvasMeasureText: MeasureText = (text, font) => {
  const css = `normal normal ${font.weight ?? 400} ${font.size}px ${font.family}`
  const key = `${css}\u0000${text}`
  let m = cache.get(key)
  if (!m) {
    ctx ??= document.createElement('canvas').getContext('2d')
    if (!ctx) throw new Error('pltly/svg: no canvas 2D context for text measurement')
    ctx.font = css
    // SVG `<text>` kerns (e.g. Arial "Pe", "Am"); canvas' default `textRendering` ('auto') doesn't at
    // small sizes, which made widths up to ~0.9px wider than plotly's `getBoundingClientRect`
    if ('textRendering' in ctx) ctx.textRendering = 'geometricPrecision'
    const tm = ctx.measureText(text)
    m = { width: tm.width, height: font.size, ascent: tm.fontBoundingBoxAscent, descent: tm.fontBoundingBoxDescent, inkAscent: tm.actualBoundingBoxAscent, inkDescent: tm.actualBoundingBoxDescent }
    cache.set(key, m)
  }
  return m
}

/** `canvasMeasureText` in a browser; elsewhere, a function that throws (pass `measureText`). */
export function defaultMeasureText(): MeasureText {
  if (typeof document !== 'undefined') return canvasMeasureText
  return () => { throw new Error('pltly/svg: text layout needs `measureText` outside a browser') }
}
