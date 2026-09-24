import type { Layout } from 'plotly.js'

/** Theme → mobile-safe → user layout layers, deep-merging axis objects at each step so e.g. mobile's
 *  `xaxis: { fixedrange: true }` doesn't clobber theme's `xaxis: { gridcolor, … }`. Shared by both
 *  backends. */
export function mergePlotLayouts(...layers: Partial<Layout>[]): Partial<Layout> {
  const AXIS_KEYS = ['xaxis', 'yaxis', 'xaxis2', 'yaxis2'] as const
  const mergeLayer = (a: Partial<Layout>, b: Partial<Layout>): Partial<Layout> => {
    const out: any = { ...a, ...b }
    for (const k of AXIS_KEYS) {
      if ((a as any)[k] && (b as any)[k]) {
        out[k] = { ...(a as any)[k], ...(b as any)[k] }
      }
    }
    return out
  }
  return layers.reduce(mergeLayer, {})
}
