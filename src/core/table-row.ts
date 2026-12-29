/**
 * A hovered point's row in a chart's table (`figureTable`, `pltly/core/table`): its x value (`pointX`) and that
 * value's key (`cellKey`), apart from the table, so the hover dock reads events without loading `figureTable`.
 */
import { dateInputToMs, ms2DateTime } from './dates'

export type TableCell = string | number | null

type Fields<K extends string> = { [k in K]?: unknown }
/** What `figureTable` reads of a trace */
export type TableTrace = Fields<'type' | 'name' | 'x' | 'y' | 'orientation' | 'legendgroup' | 'showlegend' | 'visible' | 'xaxis' | 'yaxis' | 'fill' | 'meta' | 'xhoverformat' | 'yhoverformat' | 'hovertemplate'>
/** What `figureTable` reads of a layout */
export type TableLayout = Fields<'barmode' | 'xaxis' | 'xaxis2' | 'yaxis' | 'yaxis2'>

/** An array or typed array, else `null` */
export const arr = (v: unknown): ArrayLike<unknown> | null => (Array.isArray(v) || ArrayBuffer.isView(v) ? v as unknown as ArrayLike<unknown> : null)

/** A row's identity, from its x value as plotted (`rows[i][0]`) */
export const cellKey = (x: TableCell): string => typeof x === 'number' ? `n${x}` : `s${x}`

/** The x value (a horizontal bar's y) of a trace's point, as its row in `figureTable` has it; `null` for none */
export function pointX(trace: TableTrace, index: number): TableCell {
  const horizontal = trace.type === 'bar' && trace.orientation === 'h'
  const cats = arr(horizontal ? trace.y : trace.x)
  return cats ? category(cats[index]) : index
}

/** An x value as a cell: a `Date` as its local date (plotly's reading of it), others as given */
export function category(v: unknown): TableCell {
  if (v === undefined || v === null || v === '') return null
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : ms2DateTime(dateInputToMs(v))
  return typeof v === 'number' || typeof v === 'string' ? v : String(v)
}
