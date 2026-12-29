/**
 * Text measurement for the SVG backend's legend, hover-label, tick-label and title layout, and for pies. plotly measures text with `Drawing.bBox` (the text's
 * `getBoundingClientRect` in a hidden tester `<svg>`, `components/drawing/index.ts#bBox`); we use a
 * canvas 2D context's `measureText` with the same font, which agrees with it to within sub-pixel
 * shaping/rounding differences.
 */
/** Text measurement: `width` of `text` (one line) in `font`. (`height` is informational; plotly
 *  sizes legend rows from the font size, not measured height.) Hover labels also need the font's
 *  `ascent`/`descent` (an SVG text box spans baseline − ascent to baseline + descent per line);
 *  without them, `0.8·size` / `0.2·size`. */
/** `ascent` / `descent`: the font's line, above and below the baseline. `inkAscent` / `inkDescent`: how far this
 *  text's glyphs reach (canvas `actualBoundingBox*`), where known. */
export type MeasureText = (text: string, font: { family: string, size: number, weight?: 'bold' }) => { width: number, height: number, ascent?: number, descent?: number, inkAscent?: number, inkDescent?: number }

const cache = new Map<string, ReturnType<MeasureText>>()
let ctx: CanvasRenderingContext2D | null = null

/** Fonts finishing loading (`document.fonts`' `loadingdone`: a webfont, after a chart's first layout measured its
 *  fallback) clear the measurements, bump `fontsVersion`, and tell each subscriber (a chart, to lay out again) */
let fontsVersion = 0
const fontListeners = new Set<() => void>()
let watching = false
function watchFonts() {
  if (watching || typeof document === 'undefined' || !document.fonts) return
  watching = true
  document.fonts.addEventListener('loadingdone', () => {
    cache.clear()
    fontsVersion++
    for (const l of fontListeners) l()
  })
}

/** For `useSyncExternalStore`: fonts that finish loading (`fontsVersion` after each) */
export function subscribeFonts(listener: () => void): () => void {
  watchFonts()
  fontListeners.add(listener)
  return () => { fontListeners.delete(listener) }
}
export const getFontsVersion = () => fontsVersion
/** On a server: no fonts load */
export const serverFontsVersion = () => 0

/** Canvas `measureText` (browser only), cached by font + text. `height` is `size` (plotly sizes
 *  legend rows from the font size); `ascent`/`descent` are the font's (`fontBoundingBox*`), which is
 *  what an SVG `<text>`'s bounding box spans per line (plotly measures hover labels that way). */
export const canvasMeasureText: MeasureText = (text, font) => {
  const css = `normal normal ${font.weight ?? 400} ${font.size}px ${font.family}`
  const key = `${css}\u0000${text}`
  let m = cache.get(key)
  if (!m) {
    // (from the first measurement, so a font that loads before a chart subscribes still clears it)
    watchFonts()
    ctx ??= document.createElement('canvas').getContext('2d')
    if (!ctx) throw new Error('pltly: no canvas 2D context for text measurement')
    ctx.font = css
    // SVG `<text>` kerns (e.g. Arial "Pe", "Am"); canvas' default `textRendering` ('auto') doesn't at
    // small sizes, which made widths up to ~0.9px wider than plotly's `getBoundingClientRect`. The SVG
    // backend and pies draw their text `geometricPrecision` too, so it runs as wide as measured where
    // Chrome would otherwise hint it (Linux, at 1×)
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
  return () => { throw new Error('pltly: text layout needs `measureText` outside a browser') }
}
