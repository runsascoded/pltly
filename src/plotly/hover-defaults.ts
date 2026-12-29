/**
 * `<Plot>`'s hover defaults, on both backends:
 *
 * - **`hovermode`**, when the layout has none (`defaultHovermode`): `'x unified'` where traces share an x (bars, lines),
 *   `'y unified'` for horizontal bars, `'closest'` for markers alone or anything else. plotly's own default is
 *   `'closest'`, which is rarely what a bar or line chart wants.
 * - **Per-point boxes** (`'closest'`, `'x'`, `'y'`) on the page's colors (`withHoverLabelDefaults`): the theme's
 *   background (an opaque paper's, if the layout has one) and text, each trace's color as its box's border
 *   (`withHoverColors`). `hoverlabel: { bgcolor: 'trace' }` keeps plotly's boxes in the trace's color. Any box's text
 *   reads on it (WCAG AA, `readableText`) where the app doesn't color it: a background the app sets, or a trace's.
 * - **Unified boxes** on the theme's background where they'd be white (`themedHoverLabel`).
 */
import { contrast, opacity, readableText } from '../core/color'
import { DEFAULT_COLORWAY } from '../core/colorway'
import type { PlotTheme } from '../core/theme'
import { themedHoverLabel } from './theme'

/** What the hover defaults read of a trace */
interface HoverTrace {
  type?: string
  mode?: string
  orientation?: string
  visible?: unknown
  marker?: { color?: unknown }
  line?: { color?: unknown }
  hoverlabel?: { bgcolor?: unknown, bordercolor?: unknown, font?: { color?: unknown } }
}

/** What the hover defaults read of a layout */
interface HoverLayout {
  hovermode?: unknown
  hoverlabel?: { bgcolor?: string, bordercolor?: string, font?: { color?: string } }
  paper_bgcolor?: string
  font?: { color?: string }
  colorway?: string[]
}

export type DefaultHovermode = 'x unified' | 'y unified' | 'closest'

/** `hoverlabel.bgcolor`'s value for boxes in their trace's color (plotly's per-point default) */
export const TRACE_BGCOLOR = 'trace'

const SHARED_X = new Set(['scatter', 'scattergl', 'bar', 'histogram'])
const hasLines = (t: HoverTrace) => t.mode === undefined || t.mode.includes('lines')
const isBar = (t: HoverTrace) => t.type === 'bar' || t.type === 'histogram'

/** A figure's hover mode when its layout has none: `'x unified'` for bars and lines, `'y unified'` when every trace is
 *  a horizontal bar, `'closest'` for markers alone, or any trace but scatter, bar and histogram (heatmaps); `undefined`
 *  with no traces drawn */
export function defaultHovermode(data: readonly object[]): DefaultHovermode | undefined {
  const drawn = (data as readonly HoverTrace[]).filter(t => t.visible !== false)
  if (!drawn.length) return undefined
  if (drawn.some(t => !SHARED_X.has(t.type ?? 'scatter'))) return 'closest'
  if (drawn.every(t => !isBar(t) && !hasLines(t))) return 'closest'
  if (drawn.every(t => isBar(t) && t.orientation === 'h')) return 'y unified'
  return 'x unified'
}

const perPoint = (mode: unknown) => mode === 'closest' || mode === 'x' || mode === 'y'

/**
 * A layout with its hover defaults: `hovermode` (when unset), and its boxes' colors. Per-point boxes take
 * `hoverlabel.bgcolor` (themed: an opaque paper's, else the theme's `bg`) and text that reads on it; `bgcolor: 'trace'`
 * is dropped (in any mode), for plotly's boxes in their trace's color. Unified boxes: `themedHoverLabel` (themed). Both backends'
 * `<Plot>` apply it after the app's layout; `withHoverColors` gives each trace its part.
 */
export function withHoverLabelDefaults<L>(layout: L, theme: PlotTheme, { hovermode, themed }: { hovermode?: DefaultHovermode, themed: boolean }): L {
  let out = layout as L & HoverLayout
  if (out.hovermode === undefined && hovermode) out = { ...out, hovermode }
  const traceColored = out.hoverlabel?.bgcolor === TRACE_BGCOLOR
  if (traceColored) {
    const { bgcolor: _, ...rest } = out.hoverlabel!
    out = { ...out, hoverlabel: rest }
  }
  if (!perPoint(out.hovermode)) return themed ? themedHoverLabel(out, theme) : out
  if (traceColored) return out
  const hoverlabel = out.hoverlabel ?? {}
  const bgcolor = hoverlabel.bgcolor ?? (themed ? (opacity(out.paper_bgcolor) === 1 ? out.paper_bgcolor! : theme.bg) : undefined)
  if (!bgcolor) return out
  const color = hoverlabel.font?.color ?? readableText(bgcolor, [out.font?.color, themed ? theme.font : undefined])
  return { ...out, hoverlabel: { ...hoverlabel, bgcolor, font: { ...hoverlabel.font, color } } }
}

/** Each trace's color, as its default hover box takes it (plotly's colorway skips `visible: false` traces); `null` for
 *  per-point colors (an array) */
export function traceColors(data: readonly object[], colorway: readonly string[] = DEFAULT_COLORWAY): (string | null)[] {
  let n = 0
  return (data as readonly HoverTrace[]).map(t => {
    const dflt = colorway[n % colorway.length]
    if (t.visible !== false) n++
    const marker = t.marker?.color
    const line = t.line?.color
    const own = isBar(t) || !hasLines(t) ? marker ?? line : line ?? marker
    if (own === undefined) return dflt
    return typeof own === 'string' ? own : null
  })
}

/**
 * Traces with their part of the hover defaults (after `withHoverLabelDefaults`), under per-point hover: on a box of
 * the layout's `hoverlabel.bgcolor`, the trace's color as its border; on a box in the trace's color, text that reads
 * on it. A trace's (or the layout's) own `bordercolor` / `font.color` stays.
 */
export function withHoverColors<T extends object>(data: readonly T[], layout: object): T[] {
  const { hovermode, hoverlabel = {}, colorway } = layout as HoverLayout
  if (!perPoint(hovermode)) return data as T[]
  const colors = traceColors(data, colorway)
  return data.map((trace, i) => {
    const t = trace as T & HoverTrace
    const color = colors[i]
    const own = t.hoverlabel ?? {}
    if (!color) return trace
    if (hoverlabel.bgcolor) {
      if (own.bordercolor || hoverlabel.bordercolor) return trace
      return { ...trace, hoverlabel: { ...own, bordercolor: color } }
    }
    if (own.font?.color || hoverlabel.font?.color) return trace
    const box = typeof own.bgcolor === 'string' ? own.bgcolor : color
    const text = readableText(box)
    return text === contrast(box) ? trace : { ...trace, hoverlabel: { ...own, font: { ...own.font, color: text } } }
  })
}
