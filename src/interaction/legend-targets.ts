/**
 * A legend item's two targets, the swatch and the label, each with its own hover and click action
 * (`specs/done/legend-targets.md`). Renderer-agnostic: both backends' legends route events through here.
 */
import { traceActivity, type FadeTrace } from './fade'

/** A legend item's part: its symbol, or its text */
export type LegendTarget = 'swatch' | 'label'

/** What a click does: `'pin'` pins the trace (the rest faded, or hidden with `soloMode: 'hide'`; a second click
 *  unpins), `'toggle'` hides or shows it (its swatch hollow while hidden), `false` nothing */
export type LegendClickAction = 'pin' | 'toggle' | false

/** What hovering highlights: the trace, every trace in its `legendgroup`, or nothing */
export type LegendHoverAction = 'trace' | 'group' | false

export interface LegendTargetConfig {
  click?: LegendClickAction
  hover?: LegendHoverAction
  /** A tooltip over the part while the mouse is on it (the label's while the item has keyboard focus; none on touch
   *  screens): `%{name}` is the item's name, e.g. `'Mark %{name} on each row'` */
  tip?: string
}

/** `layout.legend`'s keys for the targets */
export interface LegendTargetsLayout {
  /** plotly's: `'toggleothers'` (pltly's default: pin), `'toggle'`, or `false`; the default for both targets' click */
  itemclick?: 'toggleothers' | 'toggle' | false
  /** pltly's: the swatch's actions, over `itemclick` */
  swatch?: LegendTargetConfig
  /** pltly's: the label's actions, over `itemclick` */
  label?: LegendTargetConfig
  /** pltly's: a last item, "Hide all" (or "Show all" when every trace is hidden), when a target toggles */
  showall?: boolean
}

export type LegendTargets = Record<LegendTarget, { click: LegendClickAction, hover: LegendHoverAction, tip: string | null }>

/** Each target's actions: its own, else `itemclick`'s (`'toggleothers'` is pin), and hover highlights the trace */
export function legendTargets(legend?: LegendTargetsLayout | null): LegendTargets {
  const itemclick = legend?.itemclick
  const click: LegendClickAction = itemclick === false ? false : itemclick === 'toggle' ? 'toggle' : 'pin'
  const target = (own?: LegendTargetConfig): LegendTargets[LegendTarget] => ({
    click: own?.click !== undefined ? own.click : click,
    hover: own?.hover !== undefined ? own.hover : 'trace',
    tip: own?.tip ?? null,
  })
  return { swatch: target(legend?.swatch), label: target(legend?.label) }
}

/** Whether the swatch and the label act (or tip) differently, so a legend needs a hit region for each */
export const splitTargets = (t: LegendTargets) =>
  t.swatch.click !== t.label.click || t.swatch.hover !== t.label.hover || t.swatch.tip !== t.label.tip

/** A part's tip for an item (`%{name}`: its name), if it has one */
export const legendTip = (t: LegendTargets, target: LegendTarget, name: string): string | null =>
  t[target].tip === null ? null : t[target].tip!.split('%{name}').join(name)

/** Whether either part has a tip */
export const hasTips = (t: LegendTargets) => t.swatch.tip !== null || t.label.tip !== null

/** A legend item, as `legendTip` gets it: `onLegendItem`'s, and its state */
export interface LegendTipItem extends Omit<LegendItemEvent, 'target' | 'kind'> {
  /** Toggled off (`hiddenTraces`) */
  hidden: boolean
  /** Pinned (a shape's item never is) */
  pinned: boolean
}

/** A part's tip from its item and its state (asked again as that changes): its text, or none (`null` / `undefined`).
 *  Over `legend.swatch.tip` / `label.tip` */
export type LegendTipFn = (item: LegendTipItem, target: LegendTarget) => string | null | undefined

/** A part's tip: `fn`'s (`legendTip`), else the layout's */
export const partTip = (fn: LegendTipFn | undefined, t: LegendTargets, target: LegendTarget, item: LegendTipItem): string | null =>
  fn ? fn(item, target) ?? null : legendTip(t, target, item.trace)

/** Whether either target toggles, so the legend can offer "Hide all" / "Show all" */
export const togglesTraces = (t: LegendTargets) => t.swatch.click === 'toggle' || t.label.click === 'toggle'

/** A legend item event, as `onLegendItem` gets it */
export interface LegendItemEvent {
  /** The item's name: its trace's, or its shape's */
  trace: string
  /** Its trace's index in the data (-1 for a shape's item) */
  curveNumber: number
  /** A shape's item (`layout.shapes[i].showlegend`): its index in `layout.shapes` */
  shape?: number
  legendgroup?: string
  target: LegendTarget
  /** A button's (`<SvgPlot legendButtons>`, a `'swatch'`), or the one the label acts as: its key */
  button?: string
  kind: 'click' | 'hover' | 'unhover'
}

/** Called on every legend item event; `false` skips the built-in action (a click's pin or toggle, a hover's
 *  highlight) */
export type OnLegendItem = (e: LegendItemEvent) => boolean | void

/** `hidden` with `name` toggled */
export function toggleHidden(hidden: ReadonlySet<string>, name: string): Set<string> {
  const next = new Set(hidden)
  if (next.has(name)) next.delete(name)
  else next.add(name)
  return next
}

/** The traces with the hidden ones (and their `showlegend: false` shadows, by the fade contract) at
 *  `visible: 'legendonly'`; `traces` itself when none is hidden */
export function withHidden<T extends FadeTrace & { visible?: unknown }>(traces: readonly T[], hidden: ReadonlySet<string>): readonly T[] {
  if (!hidden.size) return traces
  const off = new Array<boolean>(traces.length).fill(false)
  for (const name of hidden) {
    traceActivity(traces, name).forEach((a, i) => { if (a === 'active') off[i] = true })
  }
  return traces.map((t, i) => off[i] && t.visible !== false ? { ...t, visible: 'legendonly' } : t)
}

/** A shape, as far as the legend goes: `showlegend: true` gives it an item (named `name`), and those with
 *  `showlegend: false` follow their `legendgroup`'s items */
export interface LegendShape {
  name?: string
  showlegend?: boolean
  legendgroup?: string
  visible?: boolean | 'legendonly'
}

/** A shape with a legend item (not `visible: false`) */
const shapeItem = (s: LegendShape) => !!s.showlegend && s.visible !== false

/** A shape's item's name (plotly's: its `name`, else `shape <i>`) */
export const shapeItemName = (s: LegendShape, i: number) => s.name ?? `shape ${i}`

/** The legend's items' names (in the legend, not `visible: false`; traces named): its traces', then its shapes', for
 *  "Hide all" */
export const legendNames = (traces: readonly FadeTrace[], shapes: readonly LegendShape[] = []): string[] => [
  ...traces.filter(t => t.showlegend !== false && t.visible !== false && t.name).map(t => t.name!),
  ...shapes.flatMap((s, i) => shapeItem(s) ? [shapeItemName(s, i)] : []),
]

/** The legend item named `name`, as `onLegendItem` reports it: a trace's (the first so named), else a shape's */
export function legendItemOf(
  traces: readonly FadeTrace[],
  shapes: readonly LegendShape[] | undefined,
  name: string,
): Pick<LegendItemEvent, 'curveNumber' | 'shape' | 'legendgroup'> | null {
  const i = traces.findIndex(t => t.name === name)
  if (i >= 0) return { curveNumber: i, legendgroup: traces[i].legendgroup }
  const k = shapes?.findIndex((s, k) => !!s.showlegend && shapeItemName(s, k) === name) ?? -1
  return k >= 0 ? { curveNumber: -1, shape: k, legendgroup: shapes![k].legendgroup } : null
}

/**
 * The shapes with the hidden ones at `visible: 'legendonly'`: an item whose name is hidden, and a shape without an
 * item (`showlegend` unset or `false`) whose `legendgroup`'s items (traces' and shapes') are all hidden. `shapes`
 * itself when none is.
 */
export function withHiddenShapes<S extends LegendShape>(
  shapes: readonly S[] | undefined,
  hidden: ReadonlySet<string>,
  traces: readonly FadeTrace[] = [],
): readonly S[] | undefined {
  if (!shapes?.length || !hidden.size) return shapes
  // each group's items: whether any shows
  const shown = new Map<string, boolean>()
  const item = (group: string | undefined, name: string) => {
    if (group) shown.set(group, (shown.get(group) ?? false) || !hidden.has(name))
  }
  for (const t of traces) if (t.showlegend !== false && t.visible !== false && t.name) item(t.legendgroup, t.name)
  shapes.forEach((s, i) => { if (shapeItem(s)) item(s.legendgroup, shapeItemName(s, i)) })
  let changed = false
  const out = shapes.map((s, i) => {
    if (s.visible === false || s.visible === 'legendonly') return s
    const off = shapeItem(s) ? hidden.has(shapeItemName(s, i)) : !!s.legendgroup && shown.get(s.legendgroup) === false
    if (!off) return s
    changed = true
    return { ...s, visible: 'legendonly' as const }
  })
  return changed ? out : shapes
}
