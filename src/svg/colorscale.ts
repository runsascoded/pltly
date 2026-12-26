/**
 * Colorscales (plotly `components/colorscale/`): the named scales (`scales.ts`), a trace's scale and
 * range (`defaults.ts`, `calc.ts`), and value → color (`helpers.ts#makeColorScaleFunc`).
 */
import { parseColor } from '../core/color'

const { max, min, round } = Math

/** `[fraction, color]` stops, from 0 to 1. */
export type ColorScale = [number, string][]

/** plotly: components/colorscale/scales.ts */
export const COLORSCALES: Record<string, ColorScale> = {
  Greys: [[0, 'rgb(0,0,0)'], [1, 'rgb(255,255,255)']],
  YlGnBu: [[0, 'rgb(8,29,88)'], [0.125, 'rgb(37,52,148)'], [0.25, 'rgb(34,94,168)'], [0.375, 'rgb(29,145,192)'], [0.5, 'rgb(65,182,196)'], [0.625, 'rgb(127,205,187)'], [0.75, 'rgb(199,233,180)'], [0.875, 'rgb(237,248,217)'], [1, 'rgb(255,255,217)']],
  Greens: [[0, 'rgb(0,68,27)'], [0.125, 'rgb(0,109,44)'], [0.25, 'rgb(35,139,69)'], [0.375, 'rgb(65,171,93)'], [0.5, 'rgb(116,196,118)'], [0.625, 'rgb(161,217,155)'], [0.75, 'rgb(199,233,192)'], [0.875, 'rgb(229,245,224)'], [1, 'rgb(247,252,245)']],
  YlOrRd: [[0, 'rgb(128,0,38)'], [0.125, 'rgb(189,0,38)'], [0.25, 'rgb(227,26,28)'], [0.375, 'rgb(252,78,42)'], [0.5, 'rgb(253,141,60)'], [0.625, 'rgb(254,178,76)'], [0.75, 'rgb(254,217,118)'], [0.875, 'rgb(255,237,160)'], [1, 'rgb(255,255,204)']],
  Bluered: [[0, 'rgb(0,0,255)'], [1, 'rgb(255,0,0)']],
  RdBu: [[0, 'rgb(5,10,172)'], [0.35, 'rgb(106,137,247)'], [0.5, 'rgb(190,190,190)'], [0.6, 'rgb(220,170,132)'], [0.7, 'rgb(230,145,90)'], [1, 'rgb(178,10,28)']],
  Reds: [[0, 'rgb(220,220,220)'], [0.2, 'rgb(245,195,157)'], [0.4, 'rgb(245,160,105)'], [1, 'rgb(178,10,28)']],
  Blues: [[0, 'rgb(5,10,172)'], [0.35, 'rgb(40,60,190)'], [0.5, 'rgb(70,100,245)'], [0.6, 'rgb(90,120,245)'], [0.7, 'rgb(106,137,247)'], [1, 'rgb(220,220,220)']],
  Picnic: [[0, 'rgb(0,0,255)'], [0.1, 'rgb(51,153,255)'], [0.2, 'rgb(102,204,255)'], [0.3, 'rgb(153,204,255)'], [0.4, 'rgb(204,204,255)'], [0.5, 'rgb(255,255,255)'], [0.6, 'rgb(255,204,255)'], [0.7, 'rgb(255,153,255)'], [0.8, 'rgb(255,102,204)'], [0.9, 'rgb(255,102,102)'], [1, 'rgb(255,0,0)']],
  Rainbow: [[0, 'rgb(150,0,90)'], [0.125, 'rgb(0,0,200)'], [0.25, 'rgb(0,25,255)'], [0.375, 'rgb(0,152,255)'], [0.5, 'rgb(44,255,150)'], [0.625, 'rgb(151,255,0)'], [0.75, 'rgb(255,234,0)'], [0.875, 'rgb(255,111,0)'], [1, 'rgb(255,0,0)']],
  Portland: [[0, 'rgb(12,51,131)'], [0.25, 'rgb(10,136,186)'], [0.5, 'rgb(242,211,56)'], [0.75, 'rgb(242,143,56)'], [1, 'rgb(217,30,30)']],
  Jet: [[0, 'rgb(0,0,131)'], [0.125, 'rgb(0,60,170)'], [0.375, 'rgb(5,255,255)'], [0.625, 'rgb(255,255,0)'], [0.875, 'rgb(250,0,0)'], [1, 'rgb(128,0,0)']],
  Hot: [[0, 'rgb(0,0,0)'], [0.3, 'rgb(230,0,0)'], [0.6, 'rgb(255,210,0)'], [1, 'rgb(255,255,255)']],
  Blackbody: [[0, 'rgb(0,0,0)'], [0.2, 'rgb(230,0,0)'], [0.4, 'rgb(230,210,0)'], [0.7, 'rgb(255,255,255)'], [1, 'rgb(160,200,255)']],
  Earth: [[0, 'rgb(0,0,130)'], [0.1, 'rgb(0,180,180)'], [0.2, 'rgb(40,210,40)'], [0.4, 'rgb(230,230,50)'], [0.6, 'rgb(120,70,20)'], [1, 'rgb(255,255,255)']],
  Electric: [[0, 'rgb(0,0,0)'], [0.15, 'rgb(30,0,100)'], [0.4, 'rgb(120,0,100)'], [0.6, 'rgb(160,90,0)'], [0.8, 'rgb(230,200,0)'], [1, 'rgb(255,250,220)']],
  Viridis: [[0, '#440154'], [0.06274509803921569, '#48186a'], [0.12549019607843137, '#472d7b'], [0.18823529411764706, '#424086'], [0.25098039215686274, '#3b528b'], [0.3137254901960784, '#33638d'], [0.3764705882352941, '#2c728e'], [0.4392156862745098, '#26828e'], [0.5019607843137255, '#21918c'], [0.5647058823529412, '#1fa088'], [0.6274509803921569, '#28ae80'], [0.6901960784313725, '#3fbc73'], [0.7529411764705882, '#5ec962'], [0.8156862745098039, '#84d44b'], [0.8784313725490196, '#addc30'], [0.9411764705882353, '#d8e219'], [1, '#fde725']],
  Cividis: [[0, 'rgb(0,32,76)'], [0.058824, 'rgb(0,42,102)'], [0.117647, 'rgb(0,52,110)'], [0.176471, 'rgb(39,63,108)'], [0.235294, 'rgb(60,74,107)'], [0.294118, 'rgb(76,85,107)'], [0.352941, 'rgb(91,95,109)'], [0.411765, 'rgb(104,106,112)'], [0.470588, 'rgb(117,117,117)'], [0.529412, 'rgb(131,129,120)'], [0.588235, 'rgb(146,140,120)'], [0.647059, 'rgb(161,152,118)'], [0.705882, 'rgb(176,165,114)'], [0.764706, 'rgb(192,177,109)'], [0.823529, 'rgb(209,191,102)'], [0.882353, 'rgb(225,204,92)'], [0.941176, 'rgb(243,219,79)'], [1, 'rgb(255,233,69)']],
}

export type ColorScaleName = keyof typeof COLORSCALES

/** plotly: scales.ts#isValidScaleArray — from 0 to 1, in order, every color one we can read. */
function isValidScaleArray(scl: unknown): scl is ColorScale {
  if (!Array.isArray(scl) || scl.length < 2) return false
  if (+scl[0]?.[0] !== 0 || +scl[scl.length - 1]?.[0] !== 1) return false
  let highest = 0
  for (const s of scl) {
    if (!Array.isArray(s) || s.length !== 2 || +s[0] < highest || typeof s[1] !== 'string' || !parseColor(s[1])) return false
    highest = +s[0]
  }
  return true
}

/** plotly: scales.ts#getScale (a name, or `[fraction, color]` stops; else RdBu), helpers.ts#flipScale. */
export function colorscaleOf(scl: string | ColorScale | undefined, reversescale = false): ColorScale {
  const named = typeof scl === 'string' ? COLORSCALES[scl] : undefined
  const scale = named ?? (isValidScaleArray(scl) ? scl.map(([f, c]): [number, string] => [+f, c]) : COLORSCALES.RdBu)
  return reversescale ? scale.map(([f, c]): [number, string] => [1 - f, c]).reverse() : scale
}

/** Whether `scl` is a scale `colorscaleOf` reads (not its RdBu fallback). */
export function isColorScale(scl: unknown): boolean {
  return (typeof scl === 'string' && scl in COLORSCALES) || isValidScaleArray(scl)
}

/** A trace's color range options (plotly's `zmin` / `zmax` / `zauto` / `zmid`). */
export interface ColorRangeOpts {
  min?: number
  max?: number
  auto?: boolean
  mid?: number
}

/**
 * plotly: colorscale/defaults.ts (`zauto` defaults to whether `zmin` < `zmax` aren't both set; with it, they're
 * ignored) + calc.ts (the values' extent; `zmid` centers it; an empty one is ±0.5 around its value).
 */
export function colorRange(vals: Iterable<number | undefined>, opts: ColorRangeOpts): [number, number] {
  const set = typeof opts.min === 'number' && typeof opts.max === 'number' && opts.min < opts.max
  const auto = opts.auto ?? !set
  let lo = Infinity
  let hi = -Infinity
  for (const v of vals) {
    if (v === undefined || !Number.isFinite(v)) continue
    if (v < lo) lo = v
    if (v > hi) hi = v
  }
  // (no values: plotly's `null`s, ±0.5 below)
  if (lo > hi) lo = hi = 0
  let cmin = auto || opts.min === undefined ? lo : opts.min
  let cmax = auto || opts.max === undefined ? hi : opts.max
  if (auto && opts.mid !== undefined) {
    const { mid } = opts
    if (cmax - mid > mid - cmin) cmin = mid - (cmax - mid)
    else if (cmax - mid < mid - cmin) cmax = mid + (mid - cmin)
  }
  if (cmin === cmax) { cmin -= 0.5; cmax += 0.5 }
  return [cmin, cmax]
}

/** `[r, g, b, a]`: channels 0–255, not rounded; alpha 0–1. */
export type ColorArray = [number, number, number, number]

/**
 * plotly: helpers.ts#extractScale + #makeColorScaleFunc — d3 v3's clamped polylinear scale from the stops (at
 * `cmin + f × (cmax − cmin)`) to their colors (tinycolor's rounded channels), each channel interpolated.
 */
export function colorScaleFunc(scale: ColorScale, [cmin, cmax]: [number, number]): (v: number) => ColorArray {
  const domain = scale.map(([f]) => cmin + f * (cmax - cmin))
  const range = scale.map(([, c]): ColorArray => {
    const { r, g, b, a } = parseColor(c)!
    return [round(r), round(g), round(b), a]
  })
  const n = domain.length
  return (v: number) => {
    // d3.bisect(domain, v, 1, n - 1) - 1
    let lo = 1, hi = n - 1
    while (lo < hi) {
      const m = (lo + hi) >>> 1
      if (v < domain[m]) hi = m
      else lo = m + 1
    }
    const j = lo - 1
    const a = domain[j]
    const span = domain[j + 1] - a || 1 / (domain[j + 1] - a)
    const t = max(0, min(1, (v - a) / span))
    const c0 = range[j], c1 = range[j + 1]
    return [0, 1, 2, 3].map(k => c0[k] * (1 - t) + c1[k] * t) as ColorArray
  }
}
