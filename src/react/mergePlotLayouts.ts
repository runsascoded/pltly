import { defined } from '../core/defined'

/** Theme → mobile-safe → user layout layers, deep-merging axis objects at each step so e.g. mobile's
 *  `xaxis: { fixedrange: true }` doesn't clobber theme's `xaxis: { gridcolor, … }`. An `undefined` keeps the
 *  earlier layer's value (as plotly's templates fill in unset attributes). Shared by both
 *  backends, each with its own layout type: `L` is the widest layer's (the user's layout). */
export function mergePlotLayouts<L extends object>(...layers: readonly L[]): L {
  const AXIS_KEYS = ['xaxis', 'yaxis', 'xaxis2', 'yaxis2'] as const
  const mergeLayer = (a: Record<string, unknown>, b: Record<string, unknown>): Record<string, unknown> => {
    const out: Record<string, unknown> = { ...a, ...defined(b) }
    for (const k of AXIS_KEYS) {
      if (a[k] && b[k]) out[k] = { ...a[k] as object, ...defined(b[k] as object) }
    }
    return out
  }
  return layers.reduce<Record<string, unknown>>((a, b) => mergeLayer(a, b as Record<string, unknown>), {}) as L
}
