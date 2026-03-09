/**
 * Visual distinction strategies for multiple series sharing a base color.
 * E.g. multiple devices, regions, or cohorts on the same chart.
 */

export type SeriesStrategy = 'hsl-nudge' | 'dash' | 'none'

export interface HslConfig {
  hueStep?: number        // degrees, default 15
  saturationStep?: number // percentage points, default 5
  lightnessStep?: number  // percentage points, default 3
}

export interface SeriesStyleConfig {
  strategy: SeriesStrategy
  hslConfig?: HslConfig
}

export interface LineProps {
  color: string
  dash?: string
}

const DASH_PATTERNS = ['solid', 'dash', 'dot', 'dashdot', 'longdash', 'longdashdot']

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
    return Math.round(255 * Math.max(0, Math.min(1, c))).toString(16).padStart(2, '0')
  }
  return `#${f(0)}${f(8)}${f(4)}`
}

/**
 * Compute line props (color, dash) for a series at the given index.
 * Offsets are symmetric around 0: for 3 series, offsets are [-1, 0, 1].
 */
export function getSeriesLineProps(
  baseColor: string,
  seriesIdx: number,
  totalSeries: number,
  config: SeriesStyleConfig,
): LineProps {
  if (config.strategy === 'none' || totalSeries <= 1) {
    return { color: baseColor }
  }

  if (config.strategy === 'dash') {
    return {
      color: baseColor,
      dash: DASH_PATTERNS[seriesIdx % DASH_PATTERNS.length],
    }
  }

  // hsl-nudge: symmetric offsets
  const { hueStep = 15, saturationStep = 5, lightnessStep = 3 } = config.hslConfig ?? {}
  const offset = seriesIdx - (totalSeries - 1) / 2
  const [h, s, l] = rgbToHsl(...hexToRgb(baseColor))
  const nudgedH = (h + offset * hueStep + 360) % 360
  const nudgedS = Math.max(0, Math.min(100, s + offset * saturationStep))
  const nudgedL = Math.max(0, Math.min(100, l + offset * lightnessStep))
  return { color: hslToHex(nudgedH, nudgedS, nudgedL) }
}
