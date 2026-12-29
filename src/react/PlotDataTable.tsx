/**
 * `<PlotDataTable>`: under a chart, a "Table" toggle that shows the numbers it plots (`figureTable`: a row per x
 * value, a column per series), and a "CSV" button that downloads them. Both backends' `datatable` prop renders it.
 * `useDataTable` gives the buttons and the table apart, for the buttons to go on a row the page already has (a chart's
 * controls, its subtitle), at its right end.
 *
 * Inline styles, with class names to find the parts by (`pltly-datatable`, `-buttons`, `-toggle`, `-csv`, `-tip`,
 * `-scroll`) and custom properties an app sets on any ancestor to theme them: `--pltly-datatable-border`,
 * `--pltly-datatable-head-bg` (the sticky header's; default: the page's, behind the table, else `useTheme`'s `bg`),
 * `--pltly-datatable-stripe` (every other row), `--pltly-datatable-pressed` (the Table button's, while the table
 * shows), `--pltly-datatable-tip-bg` / `-tip-fg` (an icon's tooltip) and `--pltly-datatable-max-height` (where the
 * table scrolls; default: the header and 15 rows).
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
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
  /** The buttons as icons (with a tooltip; their text is their accessible name), as text, or as both. Default: `'both'`
   *  in their own row (`<PlotDataTable>`), `'icons'` in a row of the page's (`useDataTable`) */
  labels?: DataTableLabels
  className?: string
  style?: CSSProperties
}

export type DataTableLabels = 'icons' | 'text' | 'both'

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
  alignItems: 'center',
  background: 'none',
  border: `1px solid ${BORDER}`,
  borderRadius: 4,
  boxSizing: 'border-box',
  color: 'inherit',
  cursor: 'pointer',
  display: 'inline-flex',
  font: 'inherit',
  gap: '0.35em',
  justifyContent: 'center',
  lineHeight: 1.2,
  padding: '0.1em 0.6em',
}
/** An icon alone: a square */
const ICON_BUTTON: CSSProperties = { ...BUTTON, width: '1.6em', height: '1.6em', padding: 0 }
const PRESSED = 'var(--pltly-datatable-pressed, color-mix(in srgb, currentColor 16%, transparent))'

/** A grid: the table */
const TableIcon = () => (
  <svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth={1.4} aria-hidden>
    <rect x={1.5} y={2.5} width={13} height={11} rx={1.5} />
    <path d="M1.5 6.5h13M1.5 10h13M6 6.5v7" />
  </svg>
)
/** An arrow down onto a tray: the download */
const DownloadIcon = () => (
  <svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M8 2v8M4.5 6.5 8 10l3.5-3.5M2.5 11v2.5h11V11" />
  </svg>
)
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

export interface DataTableParts {
  /** The "Table" and "CSV" buttons (`.pltly-datatable-buttons`), for a row of the page's: they sit at its right end
   *  (`margin-left: auto`), and in a row that wraps (`flex-wrap: wrap`), at the right end of the next line when the
   *  row is full. `null` with nothing to show */
  buttons: ReactNode
  /** The table (`.pltly-datatable`), while it shows; else `null`. For under the chart */
  panel: ReactNode
  open: boolean
  setOpen: (open: boolean) => void
  /** What the table shows, and the CSV holds */
  table: DataTable
}

/** A button's tooltip, when it shows only an icon: while a pointer is over it (a finger's only while it presses, so a
 *  tap leaves none), or a keyboard's focus is on it */
function useTip() {
  const [shown, setShown] = useState(false)
  return {
    shown,
    handlers: {
      onPointerEnter: () => setShown(true),
      onPointerLeave: () => setShown(false),
      onFocus: (e: React.FocusEvent<HTMLElement>) => { if (e.currentTarget.matches(':focus-visible')) setShown(true) },
      onBlur: () => setShown(false),
    },
  }
}

function Tip({ text, theme }: { text: string, theme: { bg: string, font: string } }) {
  return (
    <span
      className="pltly-datatable-tip"
      aria-hidden
      style={{
        position: 'absolute', top: 'calc(100% + 4px)', right: 0, zIndex: 10, pointerEvents: 'none', whiteSpace: 'nowrap',
        padding: '0.2em 0.5em', borderRadius: 4, fontSize: '0.85rem', lineHeight: 1.3,
        background: `var(--pltly-datatable-tip-bg, ${theme.font})`, color: `var(--pltly-datatable-tip-fg, ${theme.bg})`,
      }}
    >
      {text}
    </span>
  )
}

/**
 * A chart's "Table" and "CSV" buttons, and its table, apart: the buttons for a row the page already has, the table
 * for under the chart.
 *
 * ```tsx
 * const { buttons, panel } = useDataTable({ data, layout, name: 'NJ crashes, by severity' })
 * <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5em' }}>{modeButtons}{buttons}</div>
 * <Plot data={data} layout={layout} />
 * {panel}
 * ```
 */
export const useDataTable = (props: PlotDataTableProps): DataTableParts => useParts(props, false)

/** `useDataTable`; `bare`: the table without its own box (`<PlotDataTable>`'s, around the buttons too) */
function useParts({ data, layout, table: given, name, defaultOpen = false, csv = 'raw', labels = 'icons', className, style, xLabel, formatX, legendonly, total }: PlotDataTableProps, bare: boolean): DataTableParts {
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
  const toggleTip = useTip()
  const csvTip = useTip()
  if (!table.rows.length) return { buttons: null, panel: null, open, setOpen, table }

  const icons = labels !== 'text'
  const texts = labels !== 'icons'
  const button = (pressed: boolean): CSSProperties => ({ ...(texts ? BUTTON : ICON_BUTTON), ...pressed && { background: PRESSED } })
  const buttons = (
    <span className="pltly-datatable-buttons" data-pltly-keep-pin="" style={{ display: 'inline-flex', gap: '0.4em', marginLeft: 'auto' }}>
      <span style={{ position: 'relative', display: 'inline-flex' }}>
        <button
          type="button" className="pltly-datatable-toggle" aria-expanded={open} aria-label={texts ? undefined : 'Table'}
          onClick={() => setOpen(!open)} style={button(open)} {...!texts && toggleTip.handlers}
        >
          {icons && <TableIcon />}{texts && 'Table'}
        </button>
        {!texts && toggleTip.shown && <Tip text={open ? 'Hide the table' : 'Show the numbers as a table'} theme={theme} />}
      </span>
      <span style={{ position: 'relative', display: 'inline-flex' }}>
        <button
          type="button" className="pltly-datatable-csv" aria-label={texts ? undefined : 'CSV'}
          onClick={() => download(table, name, csv === 'rounded')} style={button(false)} {...!texts && csvTip.handlers}
        >
          {icons && <DownloadIcon />}{texts && 'CSV'}
        </button>
        {!texts && csvTip.shown && <Tip text={`Download the numbers (${csvFileName(name)})`} theme={theme} />}
      </span>
    </span>
  )
  const format = table.format ?? formatCell
  const head: CSSProperties = { position: 'sticky', top: 0, background: `var(--pltly-datatable-head-bg, ${pageBg ?? theme.bg})`, borderBottom: `1px solid ${BORDER}` }
  const scroll = open && (
    <div
      ref={ref}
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
  )
  const panel = scroll && !bare
    ? <div className={['pltly-datatable', className].filter(Boolean).join(' ')} data-pltly-keep-pin="" style={{ fontSize: '0.85em', marginBottom: '0.5em', ...style }}>{scroll}</div>
    : scroll || null
  return { buttons, panel, open, setOpen, table }
}

/** The buttons in a row of their own (right-aligned), and the table under them while it shows */
export function PlotDataTable({ labels = 'both', className, style, ...props }: PlotDataTableProps) {
  const { buttons, panel } = useParts({ ...props, labels }, true)
  if (!buttons) return null
  return (
    <div className={['pltly-datatable', className].filter(Boolean).join(' ')} data-pltly-keep-pin="" style={{ fontSize: '0.85em', margin: '0.25em 0 0.5em', ...style }}>
      <div style={{ display: 'flex' }}>{buttons}</div>
      {panel}
    </div>
  )
}
