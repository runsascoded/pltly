/** Which colorscales the SVG backend reads, without their colors (`colorscale.ts` has those), for the schema's check. */
import { parseColor } from '../core/color'

/** plotly: components/colorscale/scales.ts, by name (`colorscale.test.ts` keeps it in step with `COLORSCALES`). */
export const COLORSCALE_NAMES = [
  'Greys', 'YlGnBu', 'Greens', 'YlOrRd', 'Bluered', 'RdBu', 'Reds', 'Blues', 'Picnic', 'Rainbow', 'Portland', 'Jet', 'Hot',
  'Blackbody', 'Earth', 'Electric', 'Viridis', 'Cividis',
] as const

/** plotly: scales.ts#isValidScaleArray — from 0 to 1, in order, every color one we can read. */
export function isValidScaleArray(scl: unknown): scl is [number, string][] {
  if (!Array.isArray(scl) || scl.length < 2) return false
  if (+scl[0]?.[0] !== 0 || +scl[scl.length - 1]?.[0] !== 1) return false
  let highest = 0
  for (const s of scl) {
    if (!Array.isArray(s) || s.length !== 2 || +s[0] < highest || typeof s[1] !== 'string' || !parseColor(s[1])) return false
    highest = +s[0]
  }
  return true
}

/** Whether `scl` is a scale `colorscaleOf` reads (not its RdBu fallback). */
export function isColorScale(scl: unknown): boolean {
  return (typeof scl === 'string' && (COLORSCALE_NAMES as readonly string[]).includes(scl)) || isValidScaleArray(scl)
}
