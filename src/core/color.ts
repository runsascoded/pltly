/**
 * The few color computations plotly performs on layout colors (default gridline color, bar pixel
 * rounding by opacity), for the SVG backend and pies. Source: plotly `src/components/color/index.ts` (`combine`, `opacity`) and
 * `src/plots/cartesian/line_grid_defaults.ts` (grid color = `tinycolor.mix(axisColor, bgColor,
 * lightFraction)`), with tinycolor2's `mix` / `toRgbString` semantics.
 *
 * Parses hex (`#rgb`, `#rrggbb`, `#rrggbbaa`), `rgb[a](...)`, `hsl[a](...)`, `transparent`. Other
 * CSS color names are passed through to the SVG untouched, but can't be mixed/combined (callers
 * throw `UnsupportedFeatureError` if one is needed for a computation).
 */
const { max, min, round } = Math

export interface Rgba { r: number, g: number, b: number, a: number }

/** plotly: src/components/color/attributes.ts */
export const DEFAULT_LINE = '#444'
/** plotly: components/shapes/defaults.ts sets no default `line.color`, which paints as black. */
export const SHAPE_LINE = '#000'
export const BACKGROUND = '#fff'
export const LIGHT_FRACTION = 100 * (0xe - 0x4) / (0xf - 0x4)

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  h = ((h % 360) + 360) % 360 / 360
  if (s === 0) return [l * 255, l * 255, l * 255]
  const hue2rgb = (p: number, q: number, t: number) => {
    if (t < 0) t += 1
    if (t > 1) t -= 1
    if (t < 1 / 6) return p + (q - p) * 6 * t
    if (t < 1 / 2) return q
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6
    return p
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  return [hue2rgb(p, q, h + 1 / 3) * 255, hue2rgb(p, q, h) * 255, hue2rgb(p, q, h - 1 / 3) * 255]
}

export function parseColor(c: string): Rgba | null {
  const s = c.trim().toLowerCase()
  if (s === 'transparent') return { r: 0, g: 0, b: 0, a: 0 }
  let m = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(s)
  if (m) {
    let hex = m[1]
    if (hex.length <= 4) hex = hex.split('').map(ch => ch + ch).join('')
    const n = (i: number) => parseInt(hex.substr(i, 2), 16)
    return { r: n(0), g: n(2), b: n(4), a: hex.length === 8 ? n(6) / 255 : 1 }
  }
  const num = '\\s*(-?[\\d.]+%?)\\s*'
  m = new RegExp(`^(rgb|hsl)a?\\(${num},${num},${num}(?:,${num})?\\)$`).exec(s)
  if (m) {
    const v = (x: string, scale: number) => x.endsWith('%') ? parseFloat(x) / 100 * scale : parseFloat(x)
    const a = m[5] === undefined ? 1 : v(m[5], 1)
    if (m[1] === 'rgb') return { r: v(m[2], 255), g: v(m[3], 255), b: v(m[4], 255), a }
    const [r, g, b] = hslToRgb(parseFloat(m[2]), v(m[3], 1) / (m[3].endsWith('%') ? 1 : 100), v(m[4], 1) / (m[4].endsWith('%') ? 1 : 100))
    return { r, g, b, a }
  }
  return null
}

/** tinycolor2 `toRgbString`. */
export function toRgbString({ r, g, b, a }: Rgba): string {
  const cl = (x: number) => round(min(255, max(0, x)))
  const ra = round(a * 100) / 100
  return ra === 1
    ? `rgb(${cl(r)}, ${cl(g)}, ${cl(b)})`
    : `rgba(${cl(r)}, ${cl(g)}, ${cl(b)}, ${ra})`
}

/** tinycolor2 `mix(c1, c2, amount)`: `amount`% of the way from `c1` to `c2`, alpha included. */
export function mix(c1: Rgba, c2: Rgba, amount: number): Rgba {
  const p = amount / 100
  return {
    r: (c2.r - c1.r) * p + c1.r,
    g: (c2.g - c1.g) * p + c1.g,
    b: (c2.b - c1.b) * p + c1.b,
    a: (c2.a - c1.a) * p + c1.a,
  }
}

/**
 * Apparent color of `front` over `back` (itself over white if translucent).
 * plotly: src/components/color/index.ts#combine.
 */
export function combine(front: Rgba, back: Rgba = { r: 255, g: 255, b: 255, a: 1 }): Rgba {
  if (front.a === 1) return front
  const bc = back.a === 1 ? back : {
    r: 255 * (1 - back.a) + back.r * back.a,
    g: 255 * (1 - back.a) + back.g * back.a,
    b: 255 * (1 - back.a) + back.b * back.a,
    a: 1,
  }
  return {
    r: bc.r * (1 - front.a) + front.r * front.a,
    g: bc.g * (1 - front.a) + front.g * front.a,
    b: bc.b * (1 - front.a) + front.b * front.a,
    a: 1,
  }
}

/** plotly: color/index.ts#opacity — alpha of a color string; unparseable (named) colors count as opaque. */
export function opacity(c: string | undefined): number {
  if (!c) return 0
  const p = parseColor(c)
  return p ? p.a : 1
}

/** plotly: color/index.ts#addOpacity (tinycolor's rounded RGB; unparseable colors count as black). */
export function addOpacity(c: string, op: number): string {
  const { r, g, b } = rgbOf(c)
  return `rgba(${round(r)}, ${round(g)}, ${round(b)}, ${op})`
}

/** A color string's RGBA; unparseable (named) colors count as black. */
export function rgbOf(c: string): Rgba {
  return parseColor(c) ?? { r: 0, g: 0, b: 0, a: 1 }
}

/** A `textfont.shadow` as CSS `text-shadow` (plotly drawing#font): `'auto'` is a 1px outline in the text color's
 *  `contrast` (svg_text_utils#makeTextShadow), `'none'` / unset none, else the CSS as given. */
export function textShadow(shadow: string | undefined, color: string): string | undefined {
  if (!shadow || shadow === 'none') return undefined
  if (shadow !== 'auto') return shadow
  const c = contrast(color)
  return `1px 1px 1px ${c}, -1px -1px 1px ${c}, 1px -1px 1px ${c}, -1px 1px 1px ${c}`
}

/** plotly: color/index.ts#contrast (no lighten/darken amounts): white on dark (tinycolor `isDark`:
 *  perceived brightness < 128), `#444` on light. */
export function contrast(c: string): string {
  const { r, g, b } = combine(rgbOf(c))
  return (r * 299 + g * 587 + b * 114) / 1000 < 128 ? BACKGROUND : DEFAULT_LINE
}

/** tinycolor's `getLuminance` (WCAG relative luminance, alpha ignored), as plotly picks its zoom box's shade by.
 *  A CSS hook (`var(--x, fallback)`) reads its fallback; an unreadable color, 0. */
export function luminance(c: string): number {
  const hook = /^var\([^,]+,\s*(.*)\)$/.exec(c.trim())
  const rgba = parseColor(hook ? hook[1] : c)
  if (!rgba) return 0
  const lin = (v: number) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(rgba.r) + 0.7152 * lin(rgba.g) + 0.0722 * lin(rgba.b)
}

/** WCAG contrast ratio (1–21) between two colors, each over white where translucent */
export function contrastRatio(a: string, b: string): number {
  const lum = (c: string) => luminance(toRgbString(combine(rgbOf(c))))
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** Text that reads on a background (WCAG AA, 4.5:1): the first of `prefer` that does, else plotly's `contrast` pick
 *  (`#444` or white) if it does, else black or white, whichever reads better */
export function readableText(bg: string, prefer: readonly (string | undefined)[] = []): string {
  for (const c of [...prefer, contrast(bg)]) if (c && contrastRatio(c, bg) >= 4.5) return c
  return contrastRatio('#000', bg) >= contrastRatio('#fff', bg) ? '#000' : '#fff'
}
