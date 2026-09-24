/**
 * Text measurement for legend layout. plotly measures legend text with `Drawing.bBox` (the text's
 * `getBoundingClientRect` in a hidden tester `<svg>`, `components/drawing/index.ts#bBox`); we use a
 * canvas 2D context's `measureText` with the same font, which agrees with it to within sub-pixel
 * shaping/rounding differences.
 */
import type { MeasureText } from './legend'

const cache = new Map<string, { width: number, height: number }>()
let ctx: CanvasRenderingContext2D | null = null

/** Canvas `measureText` (browser only), cached by font + text. `height` is `size` (plotly sizes
 *  legend rows from the font size). */
export const canvasMeasureText: MeasureText = (text, font) => {
  const css = `normal normal 400 ${font.size}px ${font.family}`
  const key = `${css}\u0000${text}`
  let m = cache.get(key)
  if (!m) {
    ctx ??= document.createElement('canvas').getContext('2d')
    if (!ctx) throw new Error('pltly/svg: no canvas 2D context for text measurement')
    ctx.font = css
    m = { width: ctx.measureText(text).width, height: font.size }
    cache.set(key, m)
  }
  return m
}

/** `canvasMeasureText` in a browser; elsewhere, a function that throws (pass `measureText`). */
export function defaultMeasureText(): MeasureText {
  if (typeof document !== 'undefined') return canvasMeasureText
  return () => { throw new Error('pltly/svg: legend layout needs `measureText` outside a browser') }
}
