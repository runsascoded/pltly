/**
 * The plotly-subset schema `<SvgPlot>` accepts, and its validator.
 *
 * Inputs are the `data` / `layout` objects consumers already build for plotly (see
 * `specs/svg-backend.md` "API / migration posture"). Every attribute path the renderer understands is
 * listed explicitly below; anything else throws `UnsupportedFeatureError` naming the attribute (e.g.
 * `bar.textposition`), so each chart's migration surfaces its own gaps. `strict: false` downgrades
 * those to `console.warn` (the attribute is then ignored).
 *
 * Attributes marked `IGNORED` are accepted but have no effect on the static render (hover, legend
 * bookkeeping, interaction flags); they're listed so a consumer's existing figure passes validation.
 */
import type { AxisValue, ExponentFormat, TickMode } from './ticks'
import type { RangeMode } from './autorange'

export class UnsupportedFeatureError extends Error {
  constructor(readonly attribute: string, detail?: string) {
    super(`${attribute}${detail ? ` (${detail})` : ''}`)
    this.name = 'UnsupportedFeatureError'
  }
}

export type Datum = number | string | null | undefined
export type Visible = boolean | 'legendonly'
export type Dash = 'solid' | 'dot' | 'dash' | 'longdash' | 'dashdot' | 'longdashdot'

interface TraceBase {
  name?: string
  visible?: Visible
  x?: Datum[]
  y?: Datum[]
  showlegend?: boolean
  legendgroup?: string
  legendrank?: number
  /** Whole-trace opacity (marks and legend symbol). */
  opacity?: number
}

export interface ScatterTrace extends TraceBase {
  type?: 'scatter'
  /** Default like plotly: `'lines+markers'` below 20 points, else `'lines'`. */
  mode?: 'lines' | 'markers' | 'lines+markers' | 'none'
  line?: { color?: string, width?: number, dash?: Dash }
  marker?: { color?: string, size?: number }
  connectgaps?: boolean
}

export interface BarTrace extends TraceBase {
  type: 'bar'
  orientation?: 'v' | 'h'
  /** Bar width in position-axis data units (ms on date axes). */
  width?: number | number[]
  offset?: number | number[]
  marker?: { color?: string | string[], line?: { color?: string, width?: number } }
}

export type Trace = ScatterTrace | BarTrace

export interface AxisLayout {
  type?: 'linear' | 'date'
  range?: [AxisValue, AxisValue]
  autorange?: boolean
  rangemode?: RangeMode
  tickmode?: TickMode
  nticks?: number
  dtick?: number | string
  tick0?: AxisValue
  tickformat?: string
  tickvals?: AxisValue[]
  ticktext?: string[]
  exponentformat?: ExponentFormat
  separatethousands?: boolean
  minexponent?: number
  showgrid?: boolean
  gridcolor?: string
  gridwidth?: number
  zeroline?: boolean
  zerolinecolor?: string
  zerolinewidth?: number
  showline?: boolean
  linecolor?: string
  linewidth?: number
  ticks?: 'outside' | ''
  ticklen?: number
  tickwidth?: number
  tickcolor?: string
  tickfont?: { size?: number, color?: string, family?: string }
  showticklabels?: boolean
  title?: string | { text?: string, font?: { size?: number, color?: string, family?: string } }
  /** Axis-wide default color (lines, ticks, labels), plotly `ax.color`. */
  color?: string
}

export interface LegendLayout {
  orientation?: 'v' | 'h'
  x?: number
  y?: number
  xanchor?: 'auto' | 'left' | 'center' | 'right'
  yanchor?: 'auto' | 'top' | 'middle' | 'bottom'
  traceorder?: 'normal' | 'reversed' | 'grouped' | 'reversed+grouped' | 'grouped+reversed'
  tracegroupgap?: number
  entrywidth?: number
  entrywidthmode?: 'pixels' | 'fraction'
  font?: { size?: number, color?: string, family?: string }
  bgcolor?: string
  bordercolor?: string
  borderwidth?: number
}

export interface Layout {
  width?: number
  height?: number
  margin?: { l?: number, r?: number, t?: number, b?: number, pad?: number, autoexpand?: boolean }
  xaxis?: AxisLayout
  yaxis?: AxisLayout
  paper_bgcolor?: string
  plot_bgcolor?: string
  font?: { family?: string, size?: number, color?: string }
  colorway?: string[]
  barmode?: 'group' | 'stack' | 'overlay' | 'relative'
  bargap?: number
  bargroupgap?: number
  showlegend?: boolean
  legend?: LegendLayout
}

type Check = true | readonly unknown[] | ((v: unknown) => boolean)
const IGNORED = 'ignored' as const
interface SpecNode { [key: string]: Check | typeof IGNORED | SpecNode }

const isNumber = (v: unknown) => typeof v === 'number' && isFinite(v)
const isNonNegNumber = (v: unknown) => isNumber(v) && (v as number) >= 0
const isString = (v: unknown) => typeof v === 'string'
const isScalar = (v: unknown) => v === null || v === undefined || typeof v === 'number' || typeof v === 'string'
const isDataArray = (v: unknown) => Array.isArray(v) && v.every(isScalar)
const isNumOrNumArray = (v: unknown) => isNumber(v) || (Array.isArray(v) && v.every(x => x === null || isNumber(x)))
const isFont = { size: isNonNegNumber, color: isString, family: isString }

const TRACE_COMMON: SpecNode = {
  type: true,
  name: IGNORED,
  visible: [true, false, 'legendonly'],
  x: isDataArray,
  y: isDataArray,
  showlegend: [true, false],
  legendgroup: isString,
  legendrank: isNumber,
  opacity: (v: unknown) => isNumber(v) && (v as number) >= 0 && (v as number) <= 1,
  hoverinfo: IGNORED,
  hovertemplate: IGNORED,
  hovertext: IGNORED,
  hoverlabel: IGNORED,
  xhoverformat: IGNORED,
  yhoverformat: IGNORED,
  customdata: IGNORED,
  meta: IGNORED,
  uid: IGNORED,
}

export const SCATTER_SPEC: SpecNode = {
  ...TRACE_COMMON,
  type: ['scatter'],
  mode: ['lines', 'markers', 'lines+markers', 'none'],
  line: { color: isString, width: isNonNegNumber, dash: ['solid', 'dot', 'dash', 'longdash', 'dashdot', 'longdashdot'] },
  marker: { color: isString, size: isNonNegNumber },
  connectgaps: [true, false],
}

export const BAR_SPEC: SpecNode = {
  ...TRACE_COMMON,
  type: ['bar'],
  orientation: ['v', 'h'],
  width: isNumOrNumArray,
  offset: isNumOrNumArray,
  marker: {
    color: (v: unknown) => isString(v) || (Array.isArray(v) && v.every(isString)),
    line: { color: isString, width: isNonNegNumber },
  },
}

const AXIS_SPEC: SpecNode = {
  type: ['linear', 'date'],
  range: (v: unknown) => Array.isArray(v) && v.length === 2 && v.every(x => isNumber(x) || isString(x)),
  autorange: [true, false],
  rangemode: ['normal', 'tozero', 'nonnegative'],
  tickmode: ['auto', 'linear', 'array'],
  nticks: isNonNegNumber,
  dtick: (v: unknown) => isNumber(v) || isString(v),
  tick0: (v: unknown) => isNumber(v) || isString(v),
  tickformat: isString,
  tickvals: isDataArray,
  ticktext: (v: unknown) => Array.isArray(v) && v.every(isString),
  exponentformat: ['B', 'SI', 'e', 'E', 'none'],
  separatethousands: [true, false],
  minexponent: isNonNegNumber,
  showgrid: [true, false],
  gridcolor: isString,
  gridwidth: isNonNegNumber,
  zeroline: [true, false],
  zerolinecolor: isString,
  zerolinewidth: isNonNegNumber,
  showline: [true, false],
  linecolor: isString,
  linewidth: isNonNegNumber,
  ticks: ['outside', ''],
  ticklen: isNonNegNumber,
  tickwidth: isNonNegNumber,
  tickcolor: isString,
  tickfont: isFont,
  showticklabels: [true, false],
  title: { text: isString, font: isFont },
  color: isString,
  fixedrange: IGNORED,
  hoverformat: IGNORED,
  automargin: [false],
  uirevision: IGNORED,
}

/** Paper-referenced legends only (`xref`/`yref: 'container'` and titles, `itemwidth`, `itemgap`,
 *  `valign`, `indentation`, `itemsizing`, `maxheight` are not modeled). Click behavior attrs are
 *  ignored: legend clicks are pltly's (hover/pin/solo), not plotly's toggle. */
const LEGEND_SPEC: SpecNode = {
  orientation: ['v', 'h'],
  x: isNumber,
  y: isNumber,
  xanchor: ['auto', 'left', 'center', 'right'],
  yanchor: ['auto', 'top', 'middle', 'bottom'],
  xref: ['paper'],
  yref: ['paper'],
  traceorder: ['normal', 'reversed', 'grouped', 'reversed+grouped', 'grouped+reversed'],
  tracegroupgap: isNonNegNumber,
  entrywidth: isNonNegNumber,
  entrywidthmode: ['pixels', 'fraction'],
  font: isFont,
  bgcolor: isString,
  bordercolor: isString,
  borderwidth: isNonNegNumber,
  visible: [true],
  itemclick: IGNORED,
  itemdoubleclick: IGNORED,
  groupclick: IGNORED,
  uirevision: IGNORED,
}

export const LAYOUT_SPEC: SpecNode = {
  width: isNonNegNumber,
  height: isNonNegNumber,
  autosize: IGNORED,
  margin: { l: isNonNegNumber, r: isNonNegNumber, t: isNonNegNumber, b: isNonNegNumber, pad: [0], autoexpand: [true, false] },
  xaxis: AXIS_SPEC,
  yaxis: AXIS_SPEC,
  paper_bgcolor: isString,
  plot_bgcolor: isString,
  font: isFont,
  colorway: (v: unknown) => Array.isArray(v) && v.length > 0 && v.every(isString),
  barmode: ['group', 'stack', 'overlay', 'relative'],
  bargap: (v: unknown) => isNumber(v) && (v as number) >= 0 && (v as number) <= 1,
  bargroupgap: (v: unknown) => isNumber(v) && (v as number) >= 0 && (v as number) <= 1,
  showlegend: [true, false],
  legend: LEGEND_SPEC,
  hovermode: IGNORED,
  hoverlabel: IGNORED,
  hoverdistance: IGNORED,
  dragmode: IGNORED,
  uirevision: IGNORED,
  datarevision: IGNORED,
}

/** Special-cased values: the path is supported, but not with this value/shape. */
function describe(v: unknown): string {
  const s = JSON.stringify(v)
  return s === undefined ? String(v) : s.length > 40 ? s.slice(0, 37) + '...' : s
}

export type Report = (attribute: string, detail?: string) => void

function walk(obj: Record<string, unknown>, spec: SpecNode, path: string, report: Report): void {
  for (const [key, value] of Object.entries(obj)) {
    if (value === undefined) continue
    const attr = `${path}.${key}`
    const node = spec[key]
    if (node === undefined) {
      report(attr)
    } else if (node === IGNORED) {
      continue
    } else if (node === true) {
      continue
    } else if (Array.isArray(node)) {
      if (!node.includes(value)) report(attr, `value ${describe(value)}`)
    } else if (typeof node === 'function') {
      if (!node(value)) report(attr, `value ${describe(value)}`)
    } else if (typeof value === 'string' && key === 'title') {
      // plotly accepts a bare string title (legacy shorthand for `title.text`)
      continue
    } else if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      walk(value as Record<string, unknown>, node as SpecNode, attr, report)
    } else {
      report(attr, `value ${describe(value)}`)
    }
  }
}

/**
 * Check `data` + `layout` against the supported subset. Reports each unsupported attribute via
 * `report` (default: throw `UnsupportedFeatureError`).
 */
export function validate(
  data: readonly Trace[],
  layout: Layout,
  report: Report = (attr, detail) => { throw new UnsupportedFeatureError(attr, detail) },
): void {
  data.forEach(trace => {
    const type = trace.type ?? 'scatter'
    if (type === 'scatter') walk(trace as Record<string, unknown>, SCATTER_SPEC, 'scatter', report)
    else if (type === 'bar') walk(trace as Record<string, unknown>, BAR_SPEC, 'bar', report)
    else report(`${type}`, 'trace type')
  })
  walk(layout as Record<string, unknown>, LAYOUT_SPEC, 'layout', report)
}
