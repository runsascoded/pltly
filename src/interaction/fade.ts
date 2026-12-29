/**
 * Renderer-agnostic fade/solo targets: which traces are active/inactive for a given active trace
 * name, and the per-trace style overrides that follow. Both backends consume this: the plotly
 * backend (`Plot.tsx#applyFadeSolo`) dispatches the overrides via `Plotly.restyle` (or writes them
 * into the traces of a pending `Plotly.react`), and the SVG backend merges them into the data it
 * lays out, declaratively.
 */

/** Attribute overrides for active/inactive trace styling. Nested objects (e.g.
 *  `{ line: { width: 5 } }`) and dot-path keys (`{ 'line.width': 5 }`, as `Plotly.restyle` takes
 *  them) are equivalent; `null`/`undefined` means no override. */
export type StyleOverride = Record<string, any> | null | undefined
export type StyleFn = (trace: any, i: number) => StyleOverride

/** Default opacity for inactive traces when neither `inactiveStyle` nor `fadeOpacity` is given. */
export const DEFAULT_FADE_OPACITY = 0.3

export interface FadeOptions {
  /** `'hide'` mode never styles traces (visibility is handled by `soloVisibility`). */
  soloMode?: 'fade' | 'hide'
  fadeOpacity?: number
  activeStyle?: StyleFn
  inactiveStyle?: StyleFn
}

/** The trace fields fade matching reads. */
export interface FadeTrace {
  name?: string
  showlegend?: boolean
  legendgroup?: string
  hoverinfo?: string
  line?: { color?: unknown }
  marker?: { color?: unknown }
  visible?: unknown
  yaxis?: string
}

/** Per-trace role while `active` is set: `null` when nothing is active. */
export type TraceActivity = 'active' | 'inactive' | 'exempt'

/** What's highlighted: a trace (by name, with its shadows), every trace in a `legendgroup` (a legend item's group
 *  hover, `legend.swatch.hover: 'group'`), or nothing */
export type ActiveSelection = string | { group: string } | null

const traceColor = (t: FadeTrace): unknown => t.line?.color ?? t.marker?.color ?? null

/**
 * Whether each trace counts as active for `active` (a trace name, or a `legendgroup`: its traces, shadows included).
 *
 * `showlegend:false` "shadow" traces (restart-segment lines, dashed gap bridges, faded "future"
 * segments, lightened rolling-avg overlays, etc.) follow their visible sibling instead of being
 * skipped: matching is primarily by `legendgroup`. `line.color`/`marker.color` only disambiguates
 * when a single group holds >1 visible member (e.g. tomat's `losses` group with TL (red) + VL
 * (orange), where each metric's restart shadows share its color). When a group has exactly one
 * visible member, color is IGNORED, so a shadow deliberately tinted differently from its sibling
 * (crashes' `lightenColor` 12mo overlay / `fadeColor` future segment) still matches. See
 * crashes/specs/legendgroup-shadow-fade.md for the contract both consumers signed off on.
 *
 * `showlegend:false` traces with `hoverinfo: 'skip'` are `'exempt'` — the caller-managed-opacity
 * convention for ±σ band edges, where the app drives its own restyles. (`hoverinfo: 'none'` is
 * NOT exempt.)
 */
export function traceActivity(traces: readonly FadeTrace[], active: ActiveSelection): (TraceActivity | null)[] {
  if (active !== null && typeof active === 'object') {
    return traces.map(t => t.showlegend === false && t.hoverinfo === 'skip' ? 'exempt' : t.legendgroup === active.group ? 'active' : 'inactive')
  }
  type VisibleMember = { active: boolean, color: unknown }
  const visibleByGroup = new Map<string, VisibleMember[]>()
  if (active) {
    for (const trace of traces) {
      if (trace.showlegend === false) continue
      const lg = trace.legendgroup
      if (lg == null) continue
      let members = visibleByGroup.get(lg)
      if (!members) visibleByGroup.set(lg, members = [])
      members.push({ active: trace.name === active, color: traceColor(trace) })
    }
  }
  // Resolve a shadow trace's active state from its group's visible members.
  const shadowIsActive = (trace: FadeTrace): boolean => {
    const lg = trace.legendgroup
    const members = lg != null ? visibleByGroup.get(lg) : undefined
    // No visible sibling in this group → fall back to name equality (also covers groupless shadows
    // that happen to share the active name).
    if (!members || members.length === 0) return trace.name === active
    // Single visible member: shadow follows it; color irrelevant.
    if (members.length === 1) return members[0].active
    // Multiple visible members: route by color, else "any member active".
    const color = traceColor(trace)
    const match = members.find(m => m.color === color)
    return match ? match.active : members.some(m => m.active)
  }
  return traces.map(trace => {
    if (trace.showlegend === false && trace.hoverinfo === 'skip') return 'exempt'
    if (!active) return null
    const isActive = trace.showlegend === false ? shadowIsActive(trace) : trace.name === active
    return isActive ? 'active' : 'inactive'
  })
}

/**
 * Per-trace style overrides for `active` (index-aligned with `traces`; `null`/`undefined` = no
 * override). Active traces get `activeStyle`; inactive ones `inactiveStyle`, defaulting to
 * `{ opacity: fadeOpacity ?? 0.3 }`. Nothing is styled when no trace is active, for exempt
 * traces, or in `'hide'` mode.
 */
export function fadeTargets(traces: readonly FadeTrace[], active: ActiveSelection, opts: FadeOptions = {}): StyleOverride[] {
  if (opts.soloMode === 'hide') return traces.map(() => null)
  const { activeStyle, inactiveStyle, fadeOpacity } = opts
  return traceActivity(traces, active).map((role, i) => {
    if (role === 'active') return activeStyle?.(traces[i], i)
    if (role === 'inactive') return inactiveStyle ? inactiveStyle(traces[i], i) : { opacity: fadeOpacity ?? DEFAULT_FADE_OPACITY }
    return null
  })
}

/**
 * `soloMode: 'hide'`: every legend-visible trace except `active` becomes `visible: 'legendonly'`
 * (`showlegend:false` traces are left alone). Returns `traces` itself when nothing is active.
 */
export function soloVisibility<T extends FadeTrace>(traces: readonly T[], active: string | null): readonly T[] {
  if (!active) return traces
  return traces.map(t => {
    if (t.showlegend === false) return t
    return { ...t, visible: t.name === active ? true : 'legendonly' }
  })
}

const shownYAxes = (traces: readonly FadeTrace[]) =>
  new Set(traces.filter(t => t.visible !== false && t.visible !== 'legendonly').map(t => t.yaxis ?? 'y'))

/** The y axes (`'y'`, `'y2'`, …) that `soloVisibility` leaves nothing on. They keep their range: with
 *  no data, autoranging would give them plotly's meaningless default. */
export function soloEmptiedYAxes(traces: readonly FadeTrace[], active: string | null): string[] {
  const left = shownYAxes(soloVisibility(traces, active))
  return [...shownYAxes(traces)].filter(id => !left.has(id))
}

/** Flatten a nested style object (`{ line: { width: 5 } }`) to dot-paths (`{ 'line.width': 5 }`),
 *  as `Plotly.restyle` takes them. Arrays are leaf values. */
export function flattenStyle(obj: Record<string, any>, prefix = ''): Record<string, any> {
  const out: Record<string, any> = {}
  for (const k of Object.keys(obj)) {
    const v = obj[k]
    const path = prefix ? `${prefix}.${k}` : k
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      Object.assign(out, flattenStyle(v, path))
    } else {
      out[path] = v
    }
  }
  return out
}

/** Deep-merge a style override into a trace (objects merged, everything else replaced), without
 *  mutating either. `null`/`undefined` override values delete the attribute (like a `restyle` to
 *  `null`, which resets to the default). Dot-path keys (`'line.width'`) address nested attributes. */
export function applyStyle<T extends object>(trace: T, style: StyleOverride): T {
  if (!style) return trace
  const out: any = { ...trace }
  for (const [key, val] of Object.entries(style)) {
    const dot = key.indexOf('.')
    const k = dot < 0 ? key : key.slice(0, dot)
    const v = dot < 0 ? val : { [key.slice(dot + 1)]: val }
    const cur = out[k]
    if (v === null || v === undefined) delete out[k]
    else if (typeof v === 'object' && !Array.isArray(v) && cur && typeof cur === 'object' && !Array.isArray(cur)) out[k] = applyStyle(cur, v)
    else if (typeof v === 'object' && !Array.isArray(v)) out[k] = applyStyle({}, v)
    else out[k] = v
  }
  return out
}
