/**
 * plotly's `scaleanchor` / `scaleratio` (`plots/cartesian/constraints.ts`, `constrain: 'range'`): axes whose scales
 * (px per unit) keep a ratio. `constraintGroups` collects them; `enforce` widens ranges until each group's scales
 * agree; `dragLinks` is what a drag on a subplot carries along (`dragbox.ts#calcLinks`). Pure.
 */
import { letterOf, type AxisId, type Layout } from './schema'
import type { AxisType } from './ticks'

const { abs, max, min } = Math

/** Axes constrained together, each with its scale relative to the others' (plotly `_axisConstraintGroups`). */
export type ConstraintGroup = Partial<Record<AxisId, number>>

/** plotly `numerical.ALMOST_EQUAL`: scales this close count as matched. */
const ALMOST_EQUAL = 1 - 1e-6

/** plotly `alignment.FROM_BL`: where along its range an axis stays put as `enforce` widens it. */
const FROM_BL = { left: 0, center: 0.5, right: 1, bottom: 0, middle: 0.5, top: 1 } as const

const AXIS_KEY = { x: 'xaxis', x2: 'xaxis2', y: 'yaxis', y2: 'yaxis2' } as const

/**
 * plotly: constraints.ts#handleDefaults, over the axes in use (`ids`, in plotly's order): an axis's `scaleanchor` is
 * another axis of the same type, not already in its group (no loops); `scaleratio` defaults to 1 (as does 0).
 */
export function constraintGroups(layout: Layout, ids: readonly AxisId[], typeOf: (id: AxisId) => AxisType): ConstraintGroup[] {
  const groups: ConstraintGroup[] = []
  const groupOf = (id: AxisId) => groups.find(g => g[id] !== undefined) ?? null
  for (const id of ids) {
    const ax = layout[AXIS_KEY[id]]
    const anchor = ax?.scaleanchor
    if (!anchor) continue
    const group = groupOf(id)
    const linkable = ids.filter(o => o !== id && typeOf(o) === typeOf(id) && !group?.[o])
    if (!linkable.includes(anchor)) continue
    const ratio = ax.scaleratio !== undefined && ax.scaleratio > 0 ? ax.scaleratio : 1
    link(groups, id, anchor, ratio)
  }
  return groups
}

/** plotly: constraints.ts#updateConstraintGroups — `id`'s scale is `ratio` times `that`'s. */
function link(groups: ConstraintGroup[], id: AxisId, that: AxisId, ratio: number): void {
  let group = groups.find(g => g[id] !== undefined)
  if (!group) {
    group = { [id]: 1 }
    groups.push(group)
  }
  const keys = Object.keys(group) as AxisId[]
  // `that` in another group: this one joins it
  const other = groups.find(g => g !== group && g[that] !== undefined)
  if (other) {
    for (const k of keys) other[k] = other[that]! * ratio * group[k]!
    groups.splice(groups.indexOf(group), 1)
    return
  }
  if (ratio !== 1) for (const k of keys) group[k] = ratio * group[k]!
  group[that] = 1
}

/** plotly: scale_zoom.ts — `range` scaled by `factor` about the point at `fraction` of it (from its start). */
export function scaleZoom(range: readonly [number, number], factor: number, fraction: number): [number, number] {
  const center = range[0] + (range[1] - range[0]) * fraction
  return [center + (range[0] - center) * factor, center + (range[1] - center) * factor]
}

/**
 * plotly: constraints.ts#enforce (`constrain: 'range'`, a first draw: no axis `_constraintShrinkable`): in each group,
 * the axes with more px per (scaled) unit than the fewest widen their ranges to match, about their `constraintoward`
 * (default the middle). Returns the new ranges.
 */
export function enforce(
  groups: readonly ConstraintGroup[],
  axes: Partial<Record<AxisId, { range: readonly [number, number], length: number }>>,
  layout: Layout,
): Partial<Record<AxisId, [number, number]>> {
  const out: Partial<Record<AxisId, [number, number]>> = {}
  for (const group of groups) {
    const ids = (Object.keys(group) as AxisId[]).filter(id => axes[id])
    const norm = new Map(ids.map(id => {
      const { range, length } = axes[id]!
      return [id, abs(length / (range[1] - range[0])) / group[id]!]
    }))
    const scales = [...norm.values()]
    const [minScale, maxScale] = [min(...scales), max(...scales)]
    if (minScale > ALMOST_EQUAL * maxScale) continue
    for (const id of ids) {
      const scale = norm.get(id)!
      if (scale === minScale) continue
      const toward = layout[AXIS_KEY[id]]?.constraintoward ?? (letterOf(id) === 'x' ? 'center' : 'middle')
      out[id] = scaleZoom(axes[id]!.range, scale / minScale, FROM_BL[toward])
    }
  }
  return out
}

/** What a drag on a subplot carries along (plotly `dragbox.ts#calcLinks`). */
export interface DragLinks {
  /** Axes outside the drag constrained to its x axes (all of its outside links, when `constrained`). */
  x: AxisId[]
  /** Axes outside the drag constrained to its y axes. */
  y: AxisId[]
  /** Whether the drag's x and y axes are constrained to each other (the zoom box keeps the plot's aspect). */
  constrained: boolean
}

/** plotly: dragbox.ts#calcLinks — for a drag on `xs` / `ys` (its subplot's axes). */
export function dragLinks(groups: readonly ConstraintGroup[], xs: readonly AxisId[], ys: readonly AxisId[]): DragLinks {
  const dragged = new Set([...xs, ...ys])
  const x = new Set<AxisId>()
  const y = new Set<AxisId>()
  let constrained = false
  for (const group of groups) {
    const has = (id: AxisId) => group[id] !== undefined
    const outside = (Object.keys(group) as AxisId[]).filter(id => !dragged.has(id))
    if (xs.some(has)) {
      for (const id of outside) x.add(id)
      if (ys.some(has)) constrained = true
    }
    if (ys.some(has)) for (const id of outside) y.add(id)
  }
  return constrained ? { x: [...new Set([...x, ...y])], y: [], constrained } : { x: [...x], y: [...y], constrained }
}

/** The axes a drag can't move: those with `fixedrange`, and every axis constrained with one (plotly
 *  `constraints.ts#handleDefaults`). */
export function fixedAxes(groups: readonly ConstraintGroup[], layout: Layout): Set<AxisId> {
  const fixed = new Set((Object.keys(AXIS_KEY) as AxisId[]).filter(id => layout[AXIS_KEY[id]]?.fixedrange))
  for (const group of groups) {
    const ids = Object.keys(group) as AxisId[]
    if (ids.some(id => fixed.has(id))) for (const id of ids) fixed.add(id)
  }
  return fixed
}

/** plotly: dragbox.ts#zoomAxRanges's linked axes — a zoom to fractions `f0`..`f1` of the dragged axes zooms each linked
 *  axis by as much, about its center. */
export function linkedZoom(range: readonly [number, number], f0: number, f1: number): [number, number] {
  const r0 = (f0 + (1 - f1)) / 2
  const span = range[1] - range[0]
  return [range[0] + span * r0, range[0] + span * (1 - r0)]
}
