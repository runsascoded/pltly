/**
 * A chart's plotted numbers as a table (`figureTable`): one row per x value (a horizontal bar's y), one column per
 * series, and a "Total" over stacked bars; `toCsv` writes it. Pure, and typed by what it reads, so plotly's traces
 * and the SVG backend's both fit. `<PlotDataTable>` (`pltly/react`, `pltly/react/svg`) shows it under a chart.
 */
import { formatLocale, formatSpecifier } from 'd3-format'
import { dateInputToMs, ms2DateTime } from './dates'

export type TableCell = string | number | null

export interface DataTable {
  columns: string[]
  /** Raw values: numbers as plotted, x values as given (a `Date` as its local date string) */
  rows: TableCell[][]
  /** How a cell shows in a table (a CSV keeps `rows` as they are). Default: `formatCell` */
  format?: (cell: TableCell, col: number) => string
  /** How a cell reads in a rounded CSV (`toCsv(table, { rounded: true })`): as the table shows it, without thousands
   *  separators, a currency symbol or an SI prefix. Default: `roundCell` */
  csvFormat?: (cell: TableCell, col: number) => string
  /** Each column's traces after the first (indices in the figure's `data`), a Total's none: their colors, say */
  columnTraces?: number[][]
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
const nonEmpty = (v: unknown): string | undefined => typeof v === 'string' && v !== '' ? v : undefined

/** A plotted value: a number, or a string plotly reads as one; else `null` */
function num(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(+v)) return +v
  return null
}

/** A row's identity, from its x value as plotted (`rows[i][0]`) */
export const cellKey = (x: TableCell): string => typeof x === 'number' ? `n${x}` : `s${x}`

/** The x value (a horizontal bar's y) of a trace's point, as its row in `figureTable` has it; `null` for none */
export function pointX(trace: TableTrace, index: number): TableCell {
  const horizontal = trace.type === 'bar' && trace.orientation === 'h'
  const cats = arr(horizontal ? trace.y : trace.x)
  return cats ? category(cats[index]) : index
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

/** A d3 number format's spec, or `undefined` (a date format, or not one d3 reads) */
function numberSpec(spec: unknown): string | undefined {
  if (typeof spec !== 'string' || spec === '' || spec.startsWith('|')) return undefined
  try {
    d3Format(spec)
    return spec
  } catch {
    return undefined
  }
}

/** A number format for a rounded CSV: the same rounding, without thousands separators, a currency symbol, padding or
 *  an SI prefix (`s` → `r`: the same significant digits) */
function csvSpec(spec: string): string {
  const s = formatSpecifier(spec)
  Object.assign(s, { comma: false, symbol: '', width: undefined, fill: ' ', align: '>' })
  if (s.type === 's') s.type = 'r'
  return s.toString()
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

/** A cell in a rounded CSV, as `formatCell` shows it without thousands separators: whole numbers as they are, others
 *  to 2 decimals; `null` as nothing */
export function roundCell(cell: TableCell, col: number): string {
  if (cell === null) return ''
  if (typeof cell !== 'number' || col === 0 || Number.isInteger(cell)) return String(cell)
  return d3Format('.2f')(cell)
}

interface Column {
  key: string
  name: string
  group: string
  bar: boolean
  values: Map<string, number | null>
  /** Its traces' indices in `data` */
  traces: number[]
  /** Its hover's number format (d3) */
  spec?: string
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
 *   header carries its value axis' `tickprefix` / `ticksuffix` (`Ratio (×)`). A cell with no number from any of its
 *   column's traces (each `null`, or no point at that x) is blank, not 0.
 * - **Parts:** a trace with `meta: { table: { part: 'estimated' } }` still counts toward its series' column, and its
 *   own values follow it in a column of their own, "Homicides (estimated)" (`meta.table.column` names it otherwise).
 *   A Total leaves parts out (their series has them).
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
  const index = new Map<TableTrace, number>()
  data.forEach((t, i) => { if (!index.has(t)) index.set(t, i) })
  const keyOf = (t: TableTrace) => `${str(t.legendgroup)}\u0000${str(t.name)}`
  const shown = new Set(drawn.filter(t => t.showlegend !== false).map(keyOf))
  const series = drawn.filter(t => t.showlegend !== false || shown.has(keyOf(t)))

  const xs: TableCell[] = []
  const seen = new Set<string>()
  const columns = new Map<string, Column>()
  /** A series' part columns (`meta.table.part`), by its column's key */
  const parts = new Map<string, string[]>()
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
    const letter = horizontal ? 'x' : 'y'
    const template = Array.isArray(t.hovertemplate) ? t.hovertemplate[0] : t.hovertemplate
    const fromTemplate = typeof template === 'string' ? new RegExp(`%\\{${letter}:([^}]+)\\}`).exec(template)?.[1] : undefined
    const spec = numberSpec(horizontal ? t.xhoverformat : t.yhoverformat) ?? numberSpec(fromTemplate) ?? numberSpec(valAxis.hoverformat)
    const units = [valAxis.tickprefix, valAxis.ticksuffix].map(s => str(s).trim()).filter(Boolean).join(', ')
    const column = (key: string, name: string, group: string) => {
      const col: Column = columns.get(key) ?? { key, name, group, bar, values: new Map(), traces: [], units: new Set() }
      columns.set(key, col)
      col.traces.push(index.get(t)!)
      col.bar ||= bar
      col.spec ??= spec
      col.units.add(units)
      return col
    }
    const key = keyOf(t)
    const cols = [column(key, str(t.name), str(t.legendgroup))]
    const meta = obj(obj(t.meta).table)
    const partName = nonEmpty(meta.column) ?? (nonEmpty(meta.part) && `${str(t.name)} (${meta.part})`)
    if (partName) {
      const partKey = `${key}\u0000${partName}`
      if (!columns.has(partKey)) (parts.get(key) ?? parts.set(key, []).get(key)!).push(partKey)
      cols.push(column(partKey, partName, ''))
    }
    const cats = arr(horizontal ? t.y : t.x)
    const vals = arr(horizontal ? t.x : t.y) ?? []
    for (let i = 0; i < vals.length; i++) {
      const x = cats ? category(cats[i]) : i
      if (x === null) continue
      const k = cellKey(x)
      if (!seen.has(k)) {
        seen.add(k)
        xs.push(x)
      }
      const v = num(vals[i])
      for (const col of cols) {
        const had = col.values.get(k)
        if (bar) col.values.set(k, v === null ? had ?? null : clean((had ?? 0) + v))
        else if (had === undefined || had === null) col.values.set(k, v)
      }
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

  const partKeys = new Set([...parts.values()].flat())
  const seriesCols = [...columns.values()].filter(c => !partKeys.has(c.key))
  const cols = seriesCols.flatMap(c => [c, ...(parts.get(c.key) ?? []).map(k => columns.get(k)!)])
  const names = new Map<string, number>()
  for (const c of cols) names.set(c.name, (names.get(c.name) ?? 0) + 1)
  const header = (c: Column) => {
    const name = (names.get(c.name) ?? 0) > 1 && c.group ? `${c.name} (${c.group})` : c.name
    const units = c.units.size === 1 ? [...c.units][0] : ''
    return units ? `${name} (${units})` : name
  }
  const bars = seriesCols.filter(c => c.bar)
  const barmode = lay.barmode
  const total = opts.total ?? ((barmode === 'stack' || barmode === 'relative') && bars.length > 1)
  const summed = bars.length ? bars : seriesCols
  const rows = xs.map(x => {
    const k = cellKey(x)
    const vals = cols.map(c => c.values.get(k) ?? null)
    const row: TableCell[] = [opts.formatX ? opts.formatX(x) : x, ...vals]
    if (total) {
      const parts = summed.map(c => c.values.get(k)).filter((v): v is number => typeof v === 'number')
      row.push(parts.length ? clean(parts.reduce((a, b) => a + b, 0)) : null)
    }
    return row
  })

  const specs = cols.map(c => c.spec)
  const totalSpecs = new Set(summed.map(c => c.spec))
  if (total) specs.push(totalSpecs.size === 1 ? [...totalSpecs][0] : undefined)
  const shows = specs.map(s => s === undefined ? undefined : d3Format(s))
  const csvs = specs.map(s => s === undefined ? undefined : d3Format(csvSpec(s)))
  const xAxisTitle = catAxis ? titleOf(catAxis) : undefined
  return {
    columns: [opts.xLabel ?? xAxisTitle ?? xHeader(xs) ?? (horizontalFirst ? 'y' : 'x'), ...cols.map(header), ...total ? ['Total'] : []],
    rows,
    format: (cell, col) => {
      const f = col > 0 ? shows[col - 1] : undefined
      return f && typeof cell === 'number' ? f(cell) : formatCell(cell, col)
    },
    csvFormat: (cell, col) => {
      const f = col > 0 ? csvs[col - 1] : undefined
      return f && typeof cell === 'number' ? f(cell) : roundCell(cell, col)
    },
    columnTraces: [...cols.map(c => c.traces), ...total ? [[]] : []],
  }
}

const csvCell = (v: TableCell): string => {
  if (v === null) return ''
  const s = String(v)
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export interface CsvOpts {
  /** Numbers as the table shows them, without thousands separators (`csvFormat`, else `roundCell`). Default: as
   *  plotted */
  rounded?: boolean
}

/** A table as CSV: a header row, then `rows` (`null` as an empty cell), quoted per RFC 4180: as plotted, or rounded */
export function toCsv(table: Pick<DataTable, 'columns' | 'rows' | 'csvFormat'>, { rounded = false }: CsvOpts = {}): string {
  const round = table.csvFormat ?? roundCell
  const rows = rounded ? table.rows.map(r => r.map((v, col) => round(v, col))) : table.rows
  return [table.columns, ...rows].map(r => r.map(csvCell).join(',')).join('\n') + '\n'
}

/** A CSV's file name for a chart's name: "NJ Crash Data: People, by Victim Type" →
 *  "nj-crash-data-people-by-victim-type.csv"; `"data.csv"` for no name */
export function csvFileName(name?: string): string {
  const slug = (name ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return `${slug || 'data'}.csv`
}
