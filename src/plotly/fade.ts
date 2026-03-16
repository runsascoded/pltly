/**
 * HSL-based color fading for inactive traces.
 * Reduces saturation and shifts lightness toward a neutral midpoint.
 */

/** Parse hex color to [r, g, b] (0-255) */
function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ]
}

/** Convert RGB (0-255) to HSL (h: 0-360, s: 0-100, l: 0-100) */
function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l * 100]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = 0
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6
  else if (max === g) h = ((b - r) / d + 2) / 6
  else h = ((r - g) / d + 4) / 6
  return [h * 360, s * 100, l * 100]
}

/** Convert HSL to hex string */
function hslToHex(h: number, s: number, l: number): string {
  s /= 100; l /= 100
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    const c = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1)
    return Math.round(255 * c).toString(16).padStart(2, '0')
  }
  return `#${f(0)}${f(8)}${f(4)}`
}

export interface FadeOptions {
  /** When provided, return rgba(r, g, b, opacity) instead of HSL-desaturated hex */
  opacity?: number
}

/** Desaturate + fade color for inactive traces.
 *  Dark/saturated colors: HSL desaturation (s→30, l→50).
 *  Light colors (L > 70): opacity fade to avoid HSL producing wrong tints. */
export function fadeColor(hex: string, opts?: FadeOptions): string {
  if (opts?.opacity !== undefined) {
    const [r, g, b] = hexToRgb(hex)
    return `rgba(${r}, ${g}, ${b}, ${opts.opacity})`
  }
  const [h, s, l] = rgbToHsl(...hexToRgb(hex))
  // Light colors: opacity fade (HSL desaturation produces pink/blue tints for near-white)
  if (l > 70) {
    const [r, g, b] = hexToRgb(hex)
    return `rgba(${r}, ${g}, ${b}, 0.3)`
  }
  return hslToHex(h, 30, 50)
}

/** Blend a hex color toward white. `factor` controls how far: 0 = original, 1 = white. Default 0.4. */
export function lightenColor(hex: string, factor = 0.4): string {
  const [r, g, b] = hexToRgb(hex)
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)))
  return `#${clamp(r + (255 - r) * factor).toString(16).padStart(2, '0')}${clamp(g + (255 - g) * factor).toString(16).padStart(2, '0')}${clamp(b + (255 - b) * factor).toString(16).padStart(2, '0')}`
}
