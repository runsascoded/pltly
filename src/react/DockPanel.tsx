/**
 * The hover dock's readout (`useHoverDock`, `HoverDock.tsx`): the chart's table at the hovered or pinned x
 * (`figureTable`), or a heatmap's cells, in its box. Loaded when a chart first docks (`lazy.tsx`): apps that never
 * dock don't load it, nor `pltly/core/table`.
 */
import { useMemo, type CSSProperties } from 'react'
import { cellKey, figureTable, formatCell, type TableCell, type TableLayout, type TableTrace } from '../core/table'
import { category } from '../core/table-row'
import { sameCell, type CellRef } from '../interaction/cells'
import { traceColors } from '../plotly/hover-defaults'
import { stackTraceorder, type StackOrderTrace } from '../plotly/stack-order'
import type { DockCell, DockPoint, DockReadout, HoverDockOptions, PointRef } from './HoverDock'
import { useTheme } from './useTheme'

type HeatTrace = TableTrace & { z?: unknown, hovertext?: unknown, text?: unknown, x0?: unknown, dx?: unknown, y0?: unknown, dy?: unknown, transpose?: boolean }

/** A cell's x (y): `x[column]` (`y[row]`), else from `x0` / `dx` */
function along(vals: unknown, v0: unknown, d: unknown, i: number): TableCell {
  if (Array.isArray(vals)) {
    const v = vals[i]
    return typeof v === 'number' || typeof v === 'string' ? v : v instanceof Date ? v.toISOString() : null
  }
  return (typeof v0 === 'number' ? v0 : 0) + (typeof d === 'number' ? d : 1) * i
}

/** Text as the dock's head shows it: lines (`<br>`) joined by " · ", tags dropped */
const plain = (s: string) => s.replace(/<br\s*\/?>/gi, ' · ').replace(/<[^>]*>/g, '')

/** A heatmap cell's numbers and text, from `data` (so a changed figure re-reads them) */
function dockCell(data: readonly TableTrace[], ref: CellRef, formatX?: (x: TableCell) => string): DockCell | null {
  const t = data[ref.trace] as HeatTrace | undefined
  if (t?.type !== 'heatmap') return null
  const [row, col] = ref.cell
  const grid = (v: unknown) => {
    if (!Array.isArray(v)) return undefined
    const [i, j] = t.transpose ? [col, row] : [row, col]
    return Array.isArray(v[i]) ? v[i][j] : undefined
  }
  const zv = grid(t.z)
  const z = typeof zv === 'number' && Number.isFinite(zv) ? zv : null
  const x = along(t.x, t.x0, t.dx, col)
  const y = along(t.y, t.y0, t.dy, row)
  const raw = [grid(t.hovertext), grid(t.text)].find(v => v !== undefined && v !== null && v !== '')
  const text = raw === undefined ? undefined : String(raw)
  return { ...ref, name: typeof t.name === 'string' ? t.name : 'z', x, y, z, text, label: text ? plain(text) : `${formatX ? formatX(x) : x}, ${y}` }
}

/** A point of another trace than a heatmap's, from `data` (its x, y and text) */
function dockPoint(data: readonly TableTrace[], ref: PointRef): DockPoint | null {
  const t = data[ref.trace] as (TableTrace & { hovertext?: unknown, text?: unknown }) | undefined
  if (!t || t.type === 'heatmap') return null
  const at = (v: unknown) => Array.isArray(v) || ArrayBuffer.isView(v) ? (v as ArrayLike<unknown>)[ref.index] : undefined
  const horizontal = t.type === 'bar' && t.orientation === 'h'
  const [x, y] = [at(horizontal ? t.y : t.x), at(horizontal ? t.x : t.y)]
  const raw = [at(t.hovertext) ?? (typeof t.hovertext === 'string' ? t.hovertext : undefined), at(t.text) ?? (typeof t.text === 'string' ? t.text : undefined)].find(v => v !== undefined && v !== null && v !== '')
  return {
    ...ref,
    name: typeof t.name === 'string' ? t.name : `trace ${ref.trace}`,
    x: x === undefined ? ref.index : category(x),
    y: y === undefined ? null : category(y),
    text: raw === undefined ? undefined : String(raw),
  }
}

/** Points as the dock shows them: the first one's text (else its x) over a row for each one's y, in its trace's color */
const pointsReadout = (ps: DockPoint[], pinned: boolean, colors: readonly (string | null | undefined)[], formatX?: (x: TableCell) => string): DockReadout => ({
  x: ps[0].x,
  label: ps[0].text ? plain(ps[0].text) : formatX ? formatX(ps[0].x) : formatCell(ps[0].x, 0),
  rows: ps.flatMap(p => p.y === null ? [] : [{ name: p.name, value: p.y, text: formatCell(p.y, 1), color: colors[p.trace] ?? null }]),
  pinned,
  points: ps,
})

/** A cell as the dock's rows show it: its z, as its trace's */
const cellReadout = (c: DockCell, pinned: boolean): DockReadout => ({
  x: c.x,
  label: c.label,
  rows: c.z === null ? [] : [{ name: c.name, value: c.z, text: formatCell(c.z, 1), color: null }],
  pinned,
})

export interface DockPanelProps {
  /** The dock's box (its height fixed), also the placeholder's while this loads */
  box: CSSProperties
  /** `hover: 'float'`: over the chart, on the page's background, and nothing at rest */
  floating?: boolean
  data: readonly TableTrace[]
  layout?: TableLayout
  dock: HoverDockOptions
  /** A heatmap's: cells, not an x */
  cells: boolean
  /** Rows' keys (`cellKey`) */
  hovered: string | null
  pinned: string | null
  hoveredCell: CellRef | null
  pinnedCell: CellRef | null
  /** In a figure with a heatmap, other traces' points (a line's) */
  hoveredPoints?: readonly PointRef[] | null
  pinnedPoints?: readonly PointRef[] | null
  /** A device with no hover (the hint says "Tap") */
  noHover: boolean
  unpin: () => void
}

export default function DockPanel({ box, floating, data, layout, dock, cells, hovered, pinned, hoveredCell, pinnedCell, hoveredPoints, pinnedPoints, noHover, unpin }: DockPanelProps) {
  const bg = useTheme().theme.bg
  const table = useMemo(() => cells ? null : figureTable(data, layout), [cells, data, layout])
  const colors = useMemo(() => traceColors(data, (layout as { colorway?: string[] } | undefined)?.colorway), [data, layout])
  // the legend's order: a stack top-first (`stackTraceorder`), or the layout's `traceorder`
  const reversed = useMemo(() => {
    const lay = (layout ?? {}) as { legend?: { traceorder?: string } }
    return !!(lay.legend?.traceorder ?? stackTraceorder(data as readonly StackOrderTrace[], lay))?.includes('reversed')
  }, [data, layout])
  const key = pinned ?? hovered
  const row = key === null || !table ? undefined : table.rows.find(r => r[0] !== null && cellKey(r[0]) === key)
  const format = table?.format ?? formatCell
  const [hc, pc] = [hoveredCell, pinnedCell].map(c => c && dockCell(data, c, dock.formatX))
  const [hp, pp] = [hoveredPoints, pinnedPoints].map(ps => {
    const read = ps?.flatMap(p => dockPoint(data, p) ?? [])
    return read?.length ? read : null
  })
  // (a cell or a point, pinned, or hovered: one of either kind is hovered over the other kind's pin)
  const cellsOf = (hovered: DockCell | null, pinned: DockCell | null): DockReadout => ({ ...cellReadout((pinned ?? hovered)!, !!pinned), cells: { hovered, pinned } })
  const readout: DockReadout | null = hp && pc ? pointsReadout(hp, false, colors, dock.formatX)
    : hc && pp ? cellsOf(hc, null)
    : pp || hp ? pointsReadout((pp ?? hp)!, !!pp, colors, dock.formatX)
    : hc || pc ? cellsOf(hc, pc) : row && table ? {
    x: row[0],
    label: dock.formatX ? dock.formatX(row[0]) : format(row[0], 0),
    rows: legendOrder(table.columns.slice(1), table.columnTraces ?? [], reversed).flatMap(i => {
      const value = row[i + 1]
      if (value === null) return []
      const traces = table.columnTraces?.[i] ?? []
      return [{ name: table.columns[i + 1], value, text: format(value, i + 1), color: traces.length ? colors[traces[0]] ?? null : null }]
    }),
    pinned: pinned !== null && row !== undefined,
  } : null
  const hint = noHover ? 'Tap the chart for its numbers' : 'Hover over the chart for its numbers; click to pin them'
  if (floating && !readout) return null
  return (
    <div
      className={['pltly-dock', dock.className].filter(Boolean).join(' ')}
      data-pltly-keep-pin=""
      data-pinned={readout?.pinned ? '' : undefined}
      role="region"
      aria-label="Chart readout"
      style={floating ? { background: `var(--pltly-dock-bg, ${bg})`, ...box } : box}
    >
      {readout
        ? dock.render ? dock.render(readout) : readout.cells ? <DockCells cells={readout.cells} /> : <DockRows readout={readout} />
        : <div className="pltly-dock-rest" style={dock.rest ? undefined : { opacity: 0.6 }}>{dock.rest ?? hint}</div>}
      {readout?.pinned && (
        <button
          type="button" className="pltly-dock-unpin" aria-label="Unpin" onClick={unpin}
          style={{ position: 'absolute', top: '0.2em', right: '0.3em', background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', font: 'inherit', fontSize: '1.1em', lineHeight: 1, padding: '0.1em 0.3em', opacity: 0.7, pointerEvents: 'auto' }}
        >
          ×
        </button>
      )}
    </div>
  )
}

/** The table's columns (after x) in the legend's order: reversed, a series' parts still after it, a Total last */
function legendOrder(columns: string[], traces: number[][], reversed: boolean): number[] {
  const groups: number[][] = []
  columns.forEach((_, i) => {
    const own = traces[i] ?? []
    const last = groups[groups.length - 1]
    // a part (`meta.table.part`): its traces are its series'
    if (last && own.length && own.every(t => traces[last[0]].includes(t))) last.push(i)
    else groups.push([i])
  })
  const last = groups[groups.length - 1]
  const total = last && !(traces[last[0]] ?? []).length ? groups.pop()! : []
  return [...(reversed ? groups.reverse() : groups).flat(), ...total]
}

/** A heatmap's cells: the pinned one, then the hovered one (fainter) */
function DockCells({ cells: { hovered, pinned } }: { cells: NonNullable<DockReadout['cells']> }) {
  return (
    <>
      {pinned && <DockRows readout={cellReadout(pinned, true)} />}
      {hovered && !sameCell(hovered, pinned) && (
        <div className="pltly-dock-hovered" style={pinned ? { opacity: 0.75, marginTop: '0.2em' } : undefined}>
          <DockRows readout={cellReadout(hovered, false)} />
        </div>
      )}
    </>
  )
}

function DockRows({ readout: { label, rows, pinned } }: { readout: DockReadout }) {
  return (
    <>
      <div className="pltly-dock-head" style={{ fontWeight: 600, paddingRight: pinned ? '1.6em' : undefined }}>{label}</div>
      <div className="pltly-dock-rows" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(10em, 1fr))', columnGap: '1.2em' }}>
        {rows.map(r => (
          <div key={r.name} className="pltly-dock-row" data-name={r.name} style={{ display: 'flex', alignItems: 'baseline', gap: '0.4em', minWidth: 0 }}>
            <span className="pltly-dock-swatch" aria-hidden style={{ flex: 'none', width: '0.7em', height: '0.7em', borderRadius: 2, background: r.color ?? 'transparent', alignSelf: 'center' }} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.name}</span>
            <span style={{ marginLeft: 'auto', fontWeight: 600 }}>{r.text}</span>
          </div>
        ))}
      </div>
    </>
  )
}
