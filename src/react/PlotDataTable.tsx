/**
 * `<PlotDataTable>`: under a chart, a "Table" toggle that shows the numbers it plots (`figureTable`: a row per x
 * value, a column per series), and a "CSV" button that downloads them. Both backends' `datatable` prop renders it.
 *
 * Inline styles, with class names to find the parts by (`pltly-datatable`, `-buttons`, `-toggle`, `-csv`, `-scroll`)
 * and custom properties an app sets on any ancestor to theme them: `--pltly-datatable-border`,
 * `--pltly-datatable-head-bg` (the sticky header's; default: the page's, behind the table, else `useTheme`'s `bg`), `--pltly-datatable-stripe` (every
 * other row) and `--pltly-datatable-max-height` (where the table scrolls; default: the header and 15 rows).
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { csvFileName, figureTable, formatCell, toCsv, type DataTable, type FigureTableOpts, type TableLayout, type TableTrace } from '../core/table'
import { useTheme } from './useTheme'

export interface DataTableOptions extends FigureTableOpts {
  /** What the chart shows (e.g. its title and filters): the CSV's file name, as a slug (`csvFileName`), and the
   *  table's label for screen readers. Default: `data.csv` */
  name?: string
  /** A table of its own, where the traces don't map to columns one to one. Default: the figure's (`figureTable`) */
  table?: DataTable
  /** Show the table at first (default: only the buttons) */
  defaultOpen?: boolean
  /** The CSV's numbers: as plotted (`'raw'`, the default), or as the table shows them, without thousands separators
   *  (`'rounded'`: `toCsv(table, { rounded: true })`) */
  csv?: 'raw' | 'rounded'
  className?: string
  style?: CSSProperties
}

export interface PlotDataTableProps extends DataTableOptions {
  /** The chart's traces, as passed to `<Plot>` */
  data?: readonly TableTrace[]
  /** The chart's layout (`barmode`, the axes' titles and formats) */
  layout?: TableLayout
}

/** `datatable` (`<Plot>`'s, `<SvgBackend>`'s) as `<PlotDataTable>`'s options, or `undefined` for none */
export const dataTableOptions = (datatable: boolean | DataTableOptions | undefined): DataTableOptions | undefined =>
  datatable === true ? {} : datatable || undefined

const BORDER = 'var(--pltly-datatable-border, color-mix(in srgb, currentColor 25%, transparent))'
const BUTTON: CSSProperties = {
  background: 'none',
  border: `1px solid ${BORDER}`,
  borderRadius: 4,
  color: 'inherit',
  cursor: 'pointer',
  font: 'inherit',
  padding: '0.1em 0.6em',
}
const CELL: CSSProperties = { padding: '0.15em 0.6em', textAlign: 'right', whiteSpace: 'nowrap', fontWeight: 'normal' }
const FIRST: CSSProperties = { ...CELL, textAlign: 'left' }

const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

/** The first opaque background behind an element (its own, or an ancestor's): the sticky header's, so rows scroll
 *  out of sight under it */
function backgroundBehind(el: Element | null): string | undefined {
  for (; el; el = el.parentElement) {
    const bg = getComputedStyle(el).backgroundColor
    const alpha = /^rgba\(.*,\s*([\d.]+)\)$/.exec(bg)?.[1]
    if (bg.startsWith('rgb') && (alpha === undefined || Number(alpha) === 1)) return bg
  }
  return undefined
}

/** A CSV with anything past ASCII starts with a byte-order mark, so Excel reads it as UTF-8 */
function download(table: DataTable, name: string | undefined, rounded: boolean) {
  const csv = toCsv(table, { rounded })
  const blob = new Blob([/[^\x00-\x7f]/.test(csv) ? '\ufeff' + csv : csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = csvFileName(name)
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function PlotDataTable({ data, layout, table: given, name, defaultOpen = false, csv = 'raw', className, style, xLabel, formatX, legendonly, total }: PlotDataTableProps) {
  const [open, setOpen] = useState(defaultOpen)
  const { isDark, theme } = useTheme()
  const ref = useRef<HTMLDivElement>(null)
  const [pageBg, setPageBg] = useState<string>()
  useBrowserLayoutEffect(() => {
    if (open) setPageBg(backgroundBehind(ref.current))
  }, [open, isDark])
  const table = useMemo(
    () => given ?? figureTable(data ?? [], layout, { xLabel, formatX, legendonly, total }),
    [given, data, layout, xLabel, formatX, legendonly, total],
  )
  if (!table.rows.length) return null
  const format = table.format ?? formatCell
  const head: CSSProperties = { position: 'sticky', top: 0, background: `var(--pltly-datatable-head-bg, ${pageBg ?? theme.bg})`, borderBottom: `1px solid ${BORDER}` }
  return (
    <div ref={ref} className={['pltly-datatable', className].filter(Boolean).join(' ')} data-pltly-keep-pin="" style={{ fontSize: '0.85em', margin: '0.25em 0 0.5em', ...style }}>
      <div className="pltly-datatable-buttons" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5em' }}>
        <button type="button" className="pltly-datatable-toggle" aria-expanded={open} onClick={() => setOpen(!open)} style={BUTTON}>
          <span aria-hidden>{open ? '▾' : '▸'}</span> Table
        </button>
        <button type="button" className="pltly-datatable-csv" onClick={() => download(table, name, csv === 'rounded')} style={BUTTON}>
          <span aria-hidden>⤓</span> CSV
        </button>
      </div>
      {open && (
        <div
          className="pltly-datatable-scroll"
          role="region"
          aria-label={name ? `${name}: data` : 'Chart data'}
          tabIndex={0}
          style={{ maxHeight: 'var(--pltly-datatable-max-height, 27.4em)', overflow: 'auto', marginTop: '0.4em', border: `1px solid ${BORDER}`, borderRadius: 4 }}
        >
          <table style={{ borderCollapse: 'collapse', width: '100%', fontVariantNumeric: 'tabular-nums', lineHeight: 1.4 }}>
            <thead>
              <tr>{table.columns.map((c, i) => <th key={i} scope="col" style={{ ...(i ? CELL : FIRST), ...head, fontWeight: 600 }}>{c}</th>)}</tr>
            </thead>
            <tbody>
              {table.rows.map((r, ri) => (
                <tr key={ri} style={ri % 2 ? { background: 'var(--pltly-datatable-stripe, color-mix(in srgb, currentColor 6%, transparent))' } : undefined}>
                  {r.map((v, i) => i
                    ? <td key={i} style={CELL}>{format(v, i)}</td>
                    : <th key={i} scope="row" style={FIRST}>{format(v, i)}</th>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
