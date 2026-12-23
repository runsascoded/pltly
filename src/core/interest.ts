/**
 * Which of a series' points most deserve a label, when not all fit: for `layout.annotationoverlap: 'hide'`'s
 * `priority` (SVG backend), or any "label what fits" rule.
 */

type Value = number | null | undefined

const isNum = (v: Value): v is number => typeof v === 'number' && Number.isFinite(v)

/**
 * The points' indices, most interesting first: the last point, the maximum, the minimum (the latest, on ties),
 * the first point; then the other peaks and troughs, most prominent first; then the rest, from the last back.
 * Missing values (`null`, `undefined`, `NaN`) are left out.
 *
 * A peak's prominence is how far it stands above the higher of its two bases, each the lowest point between it
 * and the nearest higher point on that side (or the series' end): scipy's `peak_prominences`. A trough's is the
 * same, upside down. A plateau counts once, at its first point.
 */
export function interestOrder(ys: readonly Value[]): number[] {
  const idx = ys.flatMap((y, i) => isNum(y) ? [i] : [])
  if (!idx.length) return []
  const v = idx.map(i => ys[i] as number)
  const n = v.length
  // positions in `idx`, latest first on ties
  let hi = n - 1
  let lo = n - 1
  for (let k = n - 1; k >= 0; k--) {
    if (v[k] > v[hi]) hi = k
    if (v[k] < v[lo]) lo = k
  }
  const order: number[] = []
  const taken = new Set<number>()
  const take = (k: number) => { if (!taken.has(k)) { taken.add(k); order.push(k) } }
  for (const k of [n - 1, hi, lo, 0]) take(k)
  const extrema: { k: number, prominence: number }[] = []
  for (let k = 1; k < n - 1; k++) {
    for (const sign of [1, -1]) {
      const at = (j: number) => sign * v[j]
      if (at(k) > at(k - 1) && at(k) >= at(k + 1)) extrema.push({ k, prominence: prominence(at, k, n) })
    }
  }
  extrema.sort((a, b) => b.prominence - a.prominence || b.k - a.k)
  for (const { k } of extrema) take(k)
  for (let k = n - 1; k >= 0; k--) take(k)
  return order.map(k => idx[k])
}

/** How far peak `k` of `at` (over `0 … n-1`) stands above the higher of its bases. */
function prominence(at: (j: number) => number, k: number, n: number): number {
  const base = (step: 1 | -1) => {
    let min = at(k)
    for (let j = k + step; j >= 0 && j < n && at(j) <= at(k); j += step) min = Math.min(min, at(j))
    return min
  }
  return at(k) - Math.max(base(-1), base(1))
}

/**
 * Each point's priority (higher: more interesting), from `interestOrder`; `-1` for missing values. E.g. as
 * annotations' `priority`, one per point, with `layout.annotationoverlap: 'hide'`.
 */
export function interestPriority(ys: readonly Value[]): number[] {
  const order = interestOrder(ys)
  const out = ys.map(() => -1)
  order.forEach((i, rank) => { out[i] = order.length - rank })
  return out
}
