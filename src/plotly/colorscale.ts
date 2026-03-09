/**
 * Color scale utilities for multi-trace plots.
 * Includes built-in dark-mode-adjusted scales.
 */

export type ColorStop = [number, string]  // [position 0-1, hex color]
export type ColorScale = ColorStop[]

/** Parse hex to [r, g, b] */
function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ]
}

/** Format [r, g, b] to hex */
function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)))
  return `#${clamp(r).toString(16).padStart(2, '0')}${clamp(g).toString(16).padStart(2, '0')}${clamp(b).toString(16).padStart(2, '0')}`
}

/** Linearly interpolate between two hex colors */
export function lerpColor(a: string, b: string, t: number): string {
  const [ar, ag, ab] = hexToRgb(a)
  const [br, bg, bb] = hexToRgb(b)
  return rgbToHex(
    ar + (br - ar) * t,
    ag + (bg - ag) * t,
    ab + (bb - ab) * t,
  )
}

/** Get a color at position t ∈ [0, 1] from a color scale */
export function getColorAt(scale: ColorScale, t: number): string {
  if (t <= 0) return scale[0][1]
  if (t >= 1) return scale[scale.length - 1][1]
  for (let i = 1; i < scale.length; i++) {
    if (t <= scale[i][0]) {
      const [t0, c0] = scale[i - 1]
      const [t1, c1] = scale[i]
      const localT = (t - t0) / (t1 - t0)
      return lerpColor(c0, c1, localT)
    }
  }
  return scale[scale.length - 1][1]
}

/** Get n evenly-spaced colors from a color scale */
export function getColors(scale: ColorScale, n: number): string[] {
  if (n <= 0) return []
  if (n === 1) return [getColorAt(scale, 0.5)]
  return Array.from({ length: n }, (_, i) => getColorAt(scale, i / (n - 1)))
}

// Built-in scales (dark-mode-adjusted: brighter endpoints for visibility)

export const INFERNO: ColorScale = [
  [0, '#420a68'],
  [0.25, '#932567'],
  [0.5, '#dd513a'],
  [0.75, '#fca50a'],
  [1, '#fcffa4'],
]

export const VIRIDIS: ColorScale = [
  [0, '#7c71c0'],
  [0.25, '#2d6e8e'],
  [0.5, '#21918c'],
  [0.75, '#5ec962'],
  [1, '#c8e630'],
]

export const PLASMA: ColorScale = [
  [0, '#6a00a8'],
  [0.25, '#b12a90'],
  [0.5, '#e16462'],
  [0.75, '#fca636'],
  [1, '#f0f921'],
]

export const GRAYSCALE: ColorScale = [
  [0, '#404040'],
  [1, '#d0d0d0'],
]

export const BLUE_ORANGE: ColorScale = [
  [0, '#4575b4'],
  [0.5, '#ffffbf'],
  [1, '#d73027'],
]
