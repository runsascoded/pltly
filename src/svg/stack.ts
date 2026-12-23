/**
 * Stacked scatters (`stackgroup`), vertical only: plotly scatter/stack_defaults.ts (per-group options),
 * scatter/calc.ts (each trace's points: sorted by x, gaps), cross_trace_calc.ts (every trace in the group gets every
 * x, then the running sums, `groupnorm`).
 */

export type GroupNorm = '' | 'fraction' | 'percent'
export type StackGaps = 'infer zero' | 'interpolate'

export interface StackOpts {
  groupnorm: GroupNorm
  stackgaps: StackGaps
}

/** One trace's stacked points, in x order. */
export interface Stacked {
  x: number[]
  /** The stack's top at this trace (normalized with `groupnorm`). */
  y: number[]
  /** The trace's own value (plotly `di.sNorm || di.s`): hover's `y`. */
  s: number[]
  /** The point's index in the trace's data; `null` for a point added at another trace's x. */
  i: (number | null)[]
  /** Not a point of this trace's (a missing `y`, or another trace's x): no marker or label (plotly `gapFilter`). */
  gap: boolean[]
}

interface Calc {
  x: number
  s: number
  i: number | null
  gap: boolean
  y?: number
  sNorm?: number
}

const isNum = (v: number | undefined): v is number => v !== undefined && Number.isFinite(v)

/** plotly stack_defaults.ts: each option from the first trace that sets it, else the first trace's default. */
export function stackOpts(traces: readonly { groupnorm?: GroupNorm, stackgaps?: StackGaps }[]): StackOpts {
  return {
    groupnorm: traces.find(t => t.groupnorm !== undefined)?.groupnorm ?? '',
    stackgaps: traces.find(t => t.stackgaps !== undefined)?.stackgaps ?? 'infer zero',
  }
}

/** plotly scatter/calc.ts, stacked: points with an x, sorted; a missing y is 0, or interpolated. */
function traceCalc(x: readonly (number | undefined)[], y: readonly (number | undefined)[], interpolate: boolean): Calc[] {
  const n = Math.min(x.length, y.length)
  const cd: Calc[] = []
  let interpolateGaps = false
  for (let i = 0; i < n; i++) {
    const xi = x[i]
    if (!isNum(xi)) continue
    const yi = y[i]
    if (isNum(yi)) cd.push({ x: xi, s: yi, i, gap: false })
    else {
      cd.push({ x: xi, s: interpolate ? NaN : 0, i, gap: true })
      if (interpolate) interpolateGaps = true
    }
  }
  cd.sort((a, b) => (a.x - b.x) || (a.i! - b.i!))
  if (interpolateGaps) {
    // the ends hold the first and last values; inner gaps are linear between their neighbors
    let i = 0
    while (i < cd.length - 1 && cd[i].gap) i++
    let vali = cd[i].s
    if (!vali) vali = cd[i].s = 0
    for (let j = 0; j < i; j++) cd[j].s = vali
    let k = cd.length - 1
    while (k > i && cd[k].gap) k--
    vali = cd[k].s
    for (let j = cd.length - 1; j > k; j--) cd[j].s = vali
    while (i < k) {
      i++
      if (cd[i].gap) {
        let j = i + 1
        while (cd[j].gap) j++
        const pos0 = cd[i - 1].x
        const size0 = cd[i - 1].s
        const m = (cd[j].s - size0) / (cd[j].x - pos0)
        while (i < j) {
          cd[i].s = size0 + (cd[i].x - pos0) * m
          i++
        }
      }
    }
  }
  return cd
}

/** plotly cross_trace_calc.ts#insertBlank: a point at another trace's x. */
function insertBlank(cd: Calc[], index: number, position: number, interpolate: boolean): void {
  const entry: Calc = { x: position, s: 0, i: null, gap: true }
  cd.splice(index, 0, entry)
  const prev = index ? cd[index - 1] : undefined
  if (prev && position === prev.x) {
    entry.s = prev.s
    entry.i = prev.i
    entry.gap = prev.gap
  } else if (interpolate) {
    const next = cd[index + 1]
    entry.s = !next ? prev!.s : !prev ? next.s : prev.s + (next.s - prev.s) * (position - prev.x) / (next.x - prev.x)
  }
}

/** The stacked points of a group's traces (those shown, in data order), each given as its calc x / y. */
export function stackTraces(traces: readonly { x: readonly (number | undefined)[], y: readonly (number | undefined)[] }[], { groupnorm, stackgaps }: StackOpts): Stacked[] {
  if (!traces.length) return []
  const interpolate = stackgaps === 'interpolate'
  const cds = traces.map(t => traceCalc(t.x, t.y, interpolate))
  // every trace gets every x (a direct port of plotly's merge)
  const all = cds[0].map(d => d.x)
  for (let t = 1; t < cds.length; t++) {
    const cd = cds[t]
    let j = 0
    let k = 0
    for (; j < cd.length; j++) {
      const posj = cd[j].x
      for (; posj > all[k] && k < all.length; k++) {
        insertBlank(cd, j, all[k], interpolate)
        j++
      }
      if (posj !== all[k]) {
        for (let t2 = 0; t2 < t; t2++) insertBlank(cds[t2], k, posj, interpolate)
        all.splice(k, 0, posj)
      }
      k++
    }
    for (; k < all.length; k++) {
      insertBlank(cd, j, all[k], interpolate)
      j++
    }
  }
  for (let j = 0; j < cds[0].length; j++) {
    let sum = 0
    for (const cd of cds) {
      sum += cd[j].s
      cd[j].y = sum
    }
    if (groupnorm) {
      const norm = (groupnorm === 'fraction' ? sum : sum / 100) || 1
      for (const cd of cds) {
        cd[j].y! /= norm
        cd[j].sNorm = cd[j].s / norm
      }
    }
  }
  return cds.map(cd => ({
    x: cd.map(d => d.x),
    y: cd.map(d => d.y!),
    s: cd.map(d => d.sNorm || d.s),
    i: cd.map(d => d.i),
    gap: cd.map(d => d.gap),
  }))
}
