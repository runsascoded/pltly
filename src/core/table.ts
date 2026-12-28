/**
 * A chart's plotted numbers as a table (`figureTable`): one row per x value (a horizontal bar's y), one column per
 * series, and a "Total" over stacked bars; `toCsv` writes it. Pure, and typed by what it reads, so plotly's traces
 * and the SVG backend's both fit. `<PlotDataTable>` (`pltly/react`, `pltly/react/svg`) shows it under a chart.
 */
import { formatLocale } from 'd3-format'
import { dateInputToMs, ms2DateTime } from './dates'

export type TableCell = string | number | null

export interface DataTable {
  columns: string[]
  /** Raw values: numbers as plotted, x values as given (a `Date` as its local date string) */
  rows: TableCell[][]
  /** How a cell shows in a table (a CSV keeps `rows` as they are). Default: `formatCell` */
  format?: (cell: TableCell, col: number) => string
}

type Fields<K extends string> = { [k in K]?: unknown }
/** What `figureTable` reads of a trace */
export type TableTrace = Fields<'type' | 'name' | 'x' | 'y' | 'orientation' | 'legendgroup' | 'showlegend' | 'visible' | 'xaxis' | 'yaxis' | 'fill' | 'meta' | 'xhoverformat' | 'yhoverformat' | 'hovertemplate'>
/** What `figureTable` reads of a layout */
export type TableLayout = Fields<'barmode' | 'xaxis' | 'xaxis2' | 'yaxis' | 'yaxis2'>

export interface FigureTableOpts {
  /** The first column's header. Default: the category axis' title; else, from the values, `'Year'` (whole numbers
   *  1800–2200, or `'2024'`), `'Month'` (`'2024-05'` / `'2024-05-01'`, or month names), `'Date'` (other dates); else
   *  `'x'` (`'y'` for horizontal bars) */
  xLabel?: string
  /** Each x value as the table and CSV show it (after rows are sorted by the raw value), e.g. a date as "Dec 28" */
  formatX?: (x: TableCell) => TableCell
  /** Include `visible: 'legendonly'` traces (default: only those drawn) */
  legendonly?: boolean
  /** A "Total" column: the sum of the bar columns (of every column, without bars). Default: with `barmode`
   *  `'stack'` or `'relative'` and more than one bar column */
  total?: boolean
}

const ISO_DATE = /^\d{4}(-\d\d(-\d\d([ T].*)?)?)?$/
const MONTH = /^\d{4}-\d\d(-01([ T]0?0(:00)*(\.0+)?)?)?$/
const MONTH_NAMES = /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?$/i
/** A hyphen-minus, as spreadsheets read it (d3's default is U+2212) */
const { format: d3Format } = formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['$', ''], minus: '-' })
const SERIES_TYPES = new Set(['scatter', 'scattergl', 'bar'])

const obj = (v: unknown): Record<string, unknown> => (v !== null && typeof v === 'object' ? v as Record<string, unknown> : {})
const str = (v: unknown): string => (v === undefined || v === null ? '' : String(v))
const arr = (v: unknown): ArrayLike<unknown> | null => (Array.isArray(v) || ArrayBuffer.isView(v) ? v as unknown as ArrayLike<unknown> : null)
/** Float noise from sums (0.1 + 0.2) */
const clean = (v: number) => Number(v.toPrecision(15))
const axisKey = (id: unknown, letter: 'x' | 'y') => `${letter}axis${str(id).slice(1)}`

/** A plotted value: a number, or a string plotly reads as one; else `null` */
function num(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(+v)) return +v
  return null
}

/** An x value as a cell: a `Date` as its local date (plotly's reading of it), others as given */
function category(v: unknown): TableCell {
  if (v === undefined || v === null || v === '') return null
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : ms2DateTime(dateInputToMs(v))
  return typeof v === 'number' || typeof v === 'string' ? v : String(v)
}

function titleOf(axis: Record<string, unknown>): string | undefined {
  const t = axis.title
  const text = typeof t === 'string' ? t : obj(t).text
  return typeof text === 'string' && text.trim() !== '' ? text : undefined
}

/** A d3 number format, or `undefined` (a date format, or not one d3 reads) */
function numberFormat(spec: unknown): ((v: number) => string) | undefined {
  if (typeof spec !== 'string' || spec === '' || spec.startsWith('|')) return undefined
  try {
    return d3Format(spec)
  } catch {
    return undefined
  }
}

/** A header for x values, from what they are (see `FigureTableOpts.xLabel`) */
function xHeader(xs: TableCell[]): string | undefined {
  if (!xs.length) return undefined
  if (xs.every(x => (typeof x === 'number' && Number.isInteger(x) && x >= 1800 && x <= 2200) || (typeof x === 'string' && /^\d{4}$/.test(x)))) return 'Year'
  if (xs.every(x => typeof x === 'string' && (MONTH.test(x) || MONTH_NAMES.test(x)))) return 'Month'
  if (xs.every(x => typeof x === 'string' && ISO_DATE.test(x))) return 'Date'
  return undefined
}

/** A number with thousands separators, to 2 decimals unless whole; `null` as nothing */
export function formatCell(cell: TableCell, col: number): string {
  if (cell === null) return ''
  if (typeof cell !== 'number' || col === 0) return String(cell)
  return Number.isInteger(cell) ? d3Format(',')(cell) : d3Format(',.2f')(cell)
}

interface Column {
  key: string
  name: string
  group: string
  bar: boolean
  values: Map<string, number | null>
  fmt?: (v: number) => string
  units: Set<string>
}

/**
 * A figure's plotted numbers: one row per x value (a horizontal bar's y), one column per series.
 *
 * - **Series:** bar and scatter traces with a `name`, drawn (`visible` unset or `true`; also `'legendonly'` with
 *   `legendonly`). Left out: `meta: { table: false }`, `fill: 'toself'` (a shape's outline, not values per x), and
 *   `showlegend: false` helpers. A `showlegend: false` trace with the name (and `legendgroup`) of a shown one is a
 *   part of it, e.g. a stacked bar's second segment.
 * - **Columns:** one per name (and `legendgroup`, where names repeat across groups). Bars of one column sum (a
 *   stack's parts); scatters give their first value at each x (a line's outline or shadow doesn't count twice). A
 *   header carries its value axis' `tickprefix` / `ticksuffix` (`Ratio (×)`).
 * - **Rows:** sorted when every x is a number, or every x a date string (`2024`, `2024-05`, `2024-05-01 …`) on an
 *   axis that isn't `type: 'category'`; otherwise in the order the traces give them.
 * - **`format`:** each column's numbers as its hover shows them (`yhoverformat`, a `%{y:…}` in `hovertemplate`,
 *   or the axis' `hoverformat`; `x…` for horizontal bars), else `formatCell`.
 */
export function figureTable(data: readonly TableTrace[], layout: TableLayout = {}, opts: FigureTableOpts = {}): DataTable {
  const lay = layout as Record<string, unknown>
  const drawn = data.filter(t => {
    const type = str(t.type) || 'scatter'
    if (!SERIES_TYPES.has(type) || str(t.name) === '') return false
    if (t.visible === false || (t.visible === 'legendonly' && !opts.legendonly)) return false
    return obj(t.meta).table !== false && t.fill !== 'toself'
  })
  const keyOf = (t: TableTrace) => `${str(t.legendgroup)}\u0000${str(t.name)}`
  const shown = new Set(drawn.filter(t => t.showlegend !== false).map(keyOf))
  const series = drawn.filter(t => t.showlegend !== false || shown.has(keyOf(t)))

  const xs: TableCell[] = []
  const seen = new Set<string>()
  const columns = new Map<string, Column>()
  let catAxis: Record<string, unknown> | undefined
  let horizontalFirst = false
  for (const t of series) {
    const bar = t.type === 'bar'
    const horizontal = bar && t.orientation === 'h'
    const catId = horizontal ? t.yaxis : t.xaxis
    const valId = horizontal ? t.xaxis : t.yaxis
    if (!catAxis) {
      catAxis = obj(lay[axisKey(catId, horizontal ? 'y' : 'x')])
      horizontalFirst = horizontal
    }
    const valAxis = obj(lay[axisKey(valId, horizontal ? 'x' : 'y')])
    const key = keyOf(t)
    const col: Column = columns.get(key) ?? { key, name: str(t.name), group: str(t.legendgroup), bar, values: new Map(), units: new Set() }
    columns.set(key, col)
    col.bar ||= bar
    const letter = horizontal ? 'x' : 'y'
    const template = Array.isArray(t.hovertemplate) ? t.hovertemplate[0] : t.hovertemplate
    const fromTemplate = typeof template === 'string' ? new RegExp(`%\\{${letter}:([^}]+)\\}`).exec(template)?.[1] : undefined
    col.fmt ??= numberFormat(horizontal ? t.xhoverformat : t.yhoverformat) ?? numberFormat(fromTemplate) ?? numberFormat(valAxis.hoverformat)
    col.units.add([valAxis.tickprefix, valAxis.ticksuffix].map(s => str(s).trim()).filter(Boolean).join(', '))
    const cats = arr(horizontal ? t.y : t.x)
    const vals = arr(horizontal ? t.x : t.y) ?? []
    for (let i = 0; i < vals.length; i++) {
      const x = cats ? category(cats[i]) : i
      if (x === null) continue
      const k = typeof x === 'number' ? `n${x}` : `s${x}`
      if (!seen.has(k)) {
        seen.add(k)
        xs.push(x)
      }
      const v = num(vals[i])
      const had = col.values.get(k)
      if (bar) col.values.set(k, v === null ? had ?? null : clean((had ?? 0) + v))
      else if (had === undefined || had === null) col.values.set(k, v)
    }
  }

  const order = arr(catAxis?.categoryarray)
  if (order && (catAxis?.categoryorder === undefined || catAxis.categoryorder === 'array')) {
    const rank = new Map([...Array.from(order).entries()].map(([i, c]) => [str(c), i]))
    const at = (x: TableCell) => rank.get(str(x)) ?? order.length
    xs.sort((a, b) => at(a) - at(b))
  } else if (catAxis?.type !== 'category') {
    if (xs.every(x => typeof x === 'number')) xs.sort((a, b) => (a as number) - (b as number))
    else if (xs.every(x => typeof x === 'string' && ISO_DATE.test(x))) xs.sort()
  }

  const cols = [...columns.values()]
  const names = new Map<string, number>()
  for (const c of cols) names.set(c.name, (names.get(c.name) ?? 0) + 1)
  const header = (c: Column) => {
    const name = (names.get(c.name) ?? 0) > 1 && c.group ? `${c.name} (${c.group})` : c.name
    const units = c.units.size === 1 ? [...c.units][0] : ''
    return units ? `${name} (${units})` : name
  }
  const bars = cols.filter(c => c.bar)
  const barmode = lay.barmode
  const total = opts.total ?? ((barmode === 'stack' || barmode === 'relative') && bars.length > 1)
  const summed = bars.length ? bars : cols
  const rows = xs.map(x => {
    const k = typeof x === 'number' ? `n${x}` : `s${x}`
    const vals = cols.map(c => c.values.get(k) ?? null)
    const row: TableCell[] = [opts.formatX ? opts.formatX(x) : x, ...vals]
    if (total) {
      const parts = summed.map(c => c.values.get(k)).filter((v): v is number => typeof v === 'number')
      row.push(parts.length ? clean(parts.reduce((a, b) => a + b, 0)) : null)
    }
    return row
  })

  const fmts = cols.map(c => c.fmt)
  const totalFmts = new Set(summed.map(c => c.fmt))
  if (total) fmts.push(totalFmts.size === 1 ? [...totalFmts][0] : undefined)
  const xAxisTitle = catAxis ? titleOf(catAxis) : undefined
  return {
    columns: [opts.xLabel ?? xAxisTitle ?? xHeader(xs) ?? (horizontalFirst ? 'y' : 'x'), ...cols.map(header), ...total ? ['Total'] : []],
    rows,
    format: (cell, col) => {
      const f = col > 0 ? fmts[col - 1] : undefined
      return f && typeof cell === 'number' ? f(cell) : formatCell(cell, col)
    },
  }
}

const csvCell = (v: TableCell): string => {
  if (v === null) return ''
  const s = String(v)
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** A table as CSV: a header row, then `rows` as they are (`null` as an empty cell), quoted per RFC 4180 */
export function toCsv({ columns, rows }: Pick<DataTable, 'columns' | 'rows'>): string {
  return [columns, ...rows].map(r => r.map(csvCell).join(',')).join('\n') + '\n'
}

/** A CSV's file name for a chart's name: "NJ Crash Data: People, by Victim Type" →
 *  "nj-crash-data-people-by-victim-type.csv"; `"data.csv"` for no name */
export function csvFileName(name?: string): string {
  const slug = (name ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return `${slug || 'data'}.csv`
}
