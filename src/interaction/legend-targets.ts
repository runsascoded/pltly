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

export type LegendTargets = Record<LegendTarget, Required<LegendTargetConfig>>

/** Each target's actions: its own, else `itemclick`'s (`'toggleothers'` is pin), and hover highlights the trace */
export function legendTargets(legend?: LegendTargetsLayout | null): LegendTargets {
  const itemclick = legend?.itemclick
  const click: LegendClickAction = itemclick === false ? false : itemclick === 'toggle' ? 'toggle' : 'pin'
  const target = (own?: LegendTargetConfig): Required<LegendTargetConfig> => ({
    click: own?.click !== undefined ? own.click : click,
    hover: own?.hover !== undefined ? own.hover : 'trace',
  })
  return { swatch: target(legend?.swatch), label: target(legend?.label) }
}

/** Whether the swatch and the label act differently, so a legend needs a hit region for each */
export const splitTargets = (t: LegendTargets) => t.swatch.click !== t.label.click || t.swatch.hover !== t.label.hover

/** Whether either target toggles, so the legend can offer "Hide all" / "Show all" */
export const togglesTraces = (t: LegendTargets) => t.swatch.click === 'toggle' || t.label.click === 'toggle'

/** A legend item event, as `onLegendItem` gets it */
export interface LegendItemEvent {
  /** The trace's name */
  trace: string
  /** Its index in the data */
  curveNumber: number
  legendgroup?: string
  target: LegendTarget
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

/** The legend's traces' names (in the legend, named, not `visible: false`), for "Hide all" */
export const legendNames = (traces: readonly FadeTrace[]): string[] =>
  traces.filter(t => t.showlegend !== false && t.visible !== false && t.name).map(t => t.name!)
