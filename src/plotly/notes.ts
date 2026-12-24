/**
 * Plot notes' layers (`PlotNote`, `pltly/core`): a faint band behind the data across each range note's x's (a dotted
 * line at a point note's), and a marker at its top, whose hover text is the note's title and dates. Typed for both
 * backends. `<PlotNotes>` (`pltly/react`) shows the notes' text below the plot, and `useNotes` opens it from the
 * markers.
 */
import { dateInputToMs, dateToMs, ms2DateTime } from '../core/dates'
import {
  NOTE_GLYPHS, PRECISIONS, isRangeNote, noteColors, noteDates, noteName, noteSpan, notesAt,
  type NoteColorOverrides, type NoteX, type PointNote, type RangeNote,
} from '../core/notes'

const { max, min } = Math

/**
 * What one data point stands for, which sets where a band's edges fall. `'year'`: an axis of years (numbers), year
 * `y` spanning `y ± ½`. `'month'` / `'day'`: a date axis with a point at the start of each, spanning halfway to the
 * points either side; a finer date falls in it proportionally (a closure's first and last days, on monthly bars).
 */
export type NotePeriod = 'year' | 'month' | 'day'

/** A note's band (`'rect'`) or line, for `layout.shapes` (either backend). */
export interface NoteShape {
  type: 'rect' | 'line'
  name: string
  xref: 'x'
  yref: 'paper'
  x0: number | string
  x1: number | string
  y0: number
  y1: number
  layer: 'below'
  fillcolor?: string
  line: { width: number, color?: string, dash?: 'dot' }
}

/** A note's marker, for `layout.annotations` (either backend). */
export interface NoteAnnotation {
  name: string
  xref: 'x'
  yref: 'paper'
  x: number | string
  y: number
  xanchor: 'left' | 'center' | 'right'
  yanchor: 'top'
  xshift?: number
  text: string
  font: { size: number, color: string }
  bordercolor?: string
  borderwidth?: number
  borderpad?: number
  showarrow: false
  hovertext: string
  captureevents: true
}

export interface NoteLayersOpts<N> {
  /** Where band edges fall (`NotePeriod`). Default: none, x's as they are (a band from `x0` to `x1`, on any axis;
   *  date strings are read as instants). */
  period?: NotePeriod
  /** `'glyph'` (default): the severity's ⓘ / ⚑ / ⚠ at the band's top right; `'number'`: the note's `number`, boxed,
   *  at its top center. */
  marker?: 'glyph' | 'number'
  /** A note's number (`marker: 'number'`); default its place in `notes`, from 1. Give one that holds across plots
   *  (e.g. its place in all the app's notes) for one list below to serve several. */
  number?: (note: N, i: number) => number
  /** A marker's hover text; default `'<title> (<dates>)'`. */
  hovertext?: (note: N) => string
  /** The axis's visible range (`layout.xaxis.range`'s values): bands are clipped to it (so a marker centers on the
   *  visible part), and dropped when wholly outside. */
  xRange?: readonly [number | string | Date, number | string | Date]
  /** Colors for a dark page. */
  dark?: boolean
  colors?: NoteColorOverrides
}

const DAY = 864e5
const rank = (p: (typeof PRECISIONS)[number]) => PRECISIONS.indexOf(p)

/** The starts of the period (`period`) holding wall-clock ms `t`, and of those either side. */
function starts(t: number, period: NotePeriod): [number, number, number] {
  if (period === 'day') {
    const s = Math.floor(t / DAY) * DAY
    return [s - DAY, s, s + DAY]
  }
  const d = new Date(t)
  const [y, m] = [d.getUTCFullYear(), d.getUTCMonth()]
  return period === 'month'
    ? [Date.UTC(y, m - 1, 1), Date.UTC(y, m, 1), Date.UTC(y, m + 1, 1)]
    : [Date.UTC(y - 1, 0, 1), Date.UTC(y, 0, 1), Date.UTC(y + 1, 0, 1)]
}

/** Where wall-clock ms `t` falls on the axis: within its period's slot (halfway to the points either side),
 *  proportionally; in years on a `'year'` axis, else ms. */
function slotPos(t: number, period: NotePeriod): number {
  const [p, s, n] = starts(t, period)
  const f = (t - s) / (n - s)
  if (period === 'year') return new Date(s).getUTCFullYear() - 0.5 + f
  const [lo, hi] = [(p + s) / 2, (s + n) / 2]
  return lo + (hi - lo) * f
}

/** A point note's x on the axis: its period's point (at its start) when it's no finer than `period`, else where it
 *  falls in its slot. */
function pointPos(v: NoteX, period: NotePeriod): number {
  const { lo, precision } = noteSpan(v)
  if (rank(precision) > rank(period)) return slotPos(lo, period)
  return period === 'year' ? new Date(lo).getUTCFullYear() : starts(lo, period)[1]
}

/** A note's `[x0, x1]` on the axis (equal for a point note), as numbers: years, wall-clock ms, or the axis's own. */
function extent(n: RangeNote | PointNote, period: NotePeriod | undefined): [number, number] {
  const raw = (v: NoteX) => typeof v === 'number' ? v : dateToMs(v)
  if (!isRangeNote(n)) {
    const x = period ? pointPos(n.x, period) : raw(n.x)
    return [x, x]
  }
  if (!period) return [min(raw(n.x0), raw(n.x1)), max(raw(n.x0), raw(n.x1))]
  const [a, b] = [noteSpan(n.x0), noteSpan(n.x1)]
  return [slotPos(min(a.lo, b.lo), period), slotPos(max(a.hi, b.hi), period)]
}

/** Shapes (bands, lines) and annotations (markers) that draw `notes` on a plot: add them to its layout's (or use
 *  `withNotes`). Bands sit below the data. */
export function noteLayers<N extends RangeNote | PointNote>(notes: readonly N[], opts: NoteLayersOpts<N> = {}): { shapes: NoteShape[], annotations: NoteAnnotation[] } {
  const { period, marker = 'glyph', number = (_: N, i: number) => i + 1, dark = false, colors } = opts
  const hovertext = opts.hovertext ?? ((n: N) => `${n.title} (${noteDates(n)})`)
  const dates = period === 'month' || period === 'day' || (!period && notes.some(n => isRangeNote(n) ? typeof n.x0 === 'string' : typeof n.x === 'string'))
  const out = (x: number) => dates ? ms2DateTime(x) : x
  // (on a date axis, a `Date` or epoch ms is its local wall-clock time, as plotly reads it)
  const axis = (v: number | string | Date) => typeof v === 'number' && !dates ? v : dateInputToMs(v)
  const range = opts.xRange && [axis(opts.xRange[0]), axis(opts.xRange[1])].sort((a, b) => a - b)
  const shapes: NoteShape[] = []
  const annotations: NoteAnnotation[] = []
  notes.forEach((n, i) => {
    let [x0, x1] = extent(n, period)
    if (range) {
      if (x1 < range[0] || x0 > range[1]) return
      ;[x0, x1] = [max(x0, range[0]), min(x1, range[1])]
    }
    const c = noteColors(n.severity, dark, colors)
    const name = noteName(n.id)
    const point = !isRangeNote(n)
    shapes.push(point
      ? { type: 'line', name, xref: 'x', yref: 'paper', x0: out(x0), x1: out(x0), y0: 0, y1: 1, layer: 'below', line: { width: 1, color: c.ink, dash: 'dot' } }
      : { type: 'rect', name, xref: 'x', yref: 'paper', x0: out(x0), x1: out(x1), y0: 0, y1: 1, layer: 'below', fillcolor: c.fill, line: { width: 0 } })
    const numbered = marker === 'number'
    const at = n.marker
    annotations.push({
      name,
      xref: 'x',
      yref: 'paper',
      x: out(numbered || point ? (x0 + x1) / 2 : x1),
      y: at?.y ?? 1,
      xanchor: at?.xanchor ?? (numbered || point ? 'center' : 'right'),
      yanchor: 'top',
      ...at?.xshift !== undefined && { xshift: at.xshift },
      text: numbered ? String(number(n, i)) : NOTE_GLYPHS[n.severity ?? 'info'],
      font: { size: numbered ? 11 : 16, color: c.ink },
      ...numbered && { bordercolor: c.ink, borderwidth: 1, borderpad: 2 },
      showarrow: false,
      hovertext: hovertext(n),
      captureevents: true,
    })
  })
  return { shapes, annotations }
}

interface LayoutWithLayers {
  shapes?: readonly unknown[]
  annotations?: readonly unknown[]
  xaxis?: { range?: readonly unknown[] }
}

/** `layout` with `notes`' layers: bands before its own shapes (so below them), markers after its annotations. Clips
 *  to `layout.xaxis.range` unless `opts.xRange` says otherwise. (`L extends object`: a layout literal with none of
 *  `LayoutWithLayers`' fields, e.g. `{ height: 300 }`, would fail its weak-type check.) */
export function withNotes<L extends object, N extends RangeNote | PointNote>(layout: L, notes: readonly N[], opts: NoteLayersOpts<N> = {}): L {
  if (!notes.length) return layout
  const own: LayoutWithLayers = layout
  const range = own.xaxis?.range as NoteLayersOpts<N>['xRange'] | undefined
  const { shapes, annotations } = noteLayers(notes, { xRange: range, ...opts })
  return { ...layout, shapes: [...shapes, ...own.shapes ?? []], annotations: [...own.annotations ?? [], ...annotations] }
}

/** A hidden trace for the x-unified hover box (either backend). */
export interface NoteHoverTrace {
  type: 'scatter'
  mode: 'markers'
  name: string
  x: NoteX[]
  y: number[]
  text: string[]
  marker: { opacity: 0 }
  showlegend: false
  hovertemplate: string
}

export interface NoteHoverTraceOpts<N> {
  /** The hover line for the notes covering an x; default each one's glyph, title and dates. */
  text?: (notes: N[]) => string
  /** The trace's y (it draws nothing, but counts toward the y axis's autorange); default 0. */
  y?: number
  /** Default `'notes'`. */
  name?: string
}

/**
 * A hidden trace that adds, at each of `xs` a note covers, a line about it to the x-unified hover box: where a noted
 * stretch has no data to hover (a closed station's empty months), or to say what a hovered point is part of. `xs`:
 * the plot's x's, as its data has them. `null` if no note covers any.
 */
export function noteHoverTrace<N extends RangeNote | PointNote>(notes: readonly N[], xs: readonly NoteX[], opts: NoteHoverTraceOpts<N> = {}): NoteHoverTrace | null {
  const { y = 0, name = 'notes' } = opts
  const text = opts.text ?? ((ns: N[]) => ns.map(n => `${NOTE_GLYPHS[n.severity ?? 'info']} ${n.title} (${noteDates(n)})`).join('<br>'))
  const at = xs.flatMap(x => {
    const ns = notesAt(notes, x)
    return ns.length ? [{ x, text: text(ns) }] : []
  })
  if (!at.length) return null
  return {
    type: 'scatter',
    mode: 'markers',
    name,
    x: at.map(a => a.x),
    y: at.map(() => y),
    text: at.map(a => a.text),
    marker: { opacity: 0 },
    showlegend: false,
    hovertemplate: '%{text}<extra></extra>',
  }
}
