/**
 * The hover dock (`hover: 'dock'`, both backends' `<Plot>`): the numbers at the hovered or pinned x, in a panel under
 * the chart, in place of the box over it. The box sits nearest the data and hides some of it; the dock hides nothing,
 * keeps its place when pinned, and suits phones, where a box would sit under the thumb. `hover: 'auto'` docks on
 * devices with no hover (`(hover: none)`) and keeps the box with a mouse.
 *
 * - **Rows**: the chart's table (`figureTable`) at that x: a row per series with a value there (a swatch in its color,
 *   its name, the value as its hover formats it), in the legend's order (a stack top-first), and the Total over a
 *   stack. `dock.render` replaces them.
 * - **Hover shows, click pins**: a pinned x stays while the pointer moves elsewhere (as a pinned legend item does),
 *   until a click on it again, its ×, Escape, or a click outside the chart and dock.
 * - **Touch**: hover is ignored; a tap pins, and a scrub (`touch: 'scrub'`) moves the pin.
 * - **A fixed height** (`--pltly-dock-height`, about 4 lines), scrolling inside, so the page under it doesn't move.
 *   With nothing hovered or pinned it shows `dock.rest` (the latest numbers, a summary), else a hint.
 *
 * Class names to find the parts by (`pltly-dock`, `-head`, `-rows`, `-row`, `-swatch`, `-unpin`, `-rest`); custom
 * properties to theme it: `--pltly-dock-height`, `--pltly-dock-border`.
 */
import { useCallback, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { cellKey, figureTable, formatCell, pointX, type TableCell, type TableLayout, type TableTrace } from '../core/table'
import { useOutsideDismiss } from '../interaction/useOutsideDismiss'
import { traceColors } from '../plotly/hover-defaults'
import { stackTraceorder, type StackOrderTrace } from '../plotly/stack-order'
import type { CustomHoverHandlers } from './plot-props'
import { useMatchMedia } from './useMatchMedia'

/** Where a chart's hover readout goes: a box over it (plotly's), a dock under it, or the box with a mouse and the dock
 *  without one */
export type HoverPlacement = 'box' | 'dock' | 'auto'

export interface DockRow {
  name: string
  value: TableCell
  /** As the dock shows it (the series' hover format) */
  text: string
  /** Its swatch; `null` for none (a Total, per-point colors) */
  color: string | null
}

export interface DockReadout {
  /** The x value (a horizontal bar chart's y), as plotted */
  x: TableCell
  /** As the dock's head shows it (`dock.formatX`) */
  label: string
  /** Each series with a value at `x`, then the Total over a stack */
  rows: DockRow[]
  pinned: boolean
}

export interface HoverDockOptions {
  /** What the dock shows with nothing hovered or pinned, e.g. the latest numbers or the view's totals. Default: a hint
   *  ("Hover over the chart for its numbers; click to pin them", or "Tap …" without hover) */
  rest?: ReactNode
  /** Its content for a hovered or pinned x, in place of the rows */
  render?: (readout: DockReadout) => ReactNode
  /** The x value in the dock's head. Default: as plotted */
  formatX?: (x: TableCell) => string
  className?: string
  style?: CSSProperties
}

/** A second click on the same x this soon is the same click (stock plotly's second per tap) */
const REPEAT_MS = 300

const BORDER = 'var(--pltly-dock-border, color-mix(in srgb, currentColor 20%, transparent))'

/** What `useHoverDock` takes of `<Plot>`'s props */
export interface HoverDockProps {
  data: readonly TableTrace[]
  layout?: TableLayout
  hover?: HoverPlacement
  dock?: HoverDockOptions
  /** An app's own `customHover`: no dock */
  customHover?: CustomHoverHandlers
}

export interface HoverDock {
  /** Docked: the handlers both backends take as `customHover` (events only, no box) */
  customHover?: CustomHoverHandlers
  /** The hover mode the dock reads events in: `'closest'` for horizontal bars (the bar under the pointer; the SVG
   *  backend has no `'y'`) */
  hovermode: 'x' | 'closest'
  /** The dock, for under the chart; `null` when not docked */
  node: ReactNode
}

/** A row's key, from a hover event's first point */
function eventKey(data: readonly TableTrace[], event: { points?: { curveNumber?: number, pointIndex?: number, pointNumber?: number }[] }): string | null {
  const p = event.points?.[0]
  const trace = p && data[p.curveNumber ?? 0]
  if (!p || !trace) return null
  const x = pointX(trace, p.pointIndex ?? p.pointNumber ?? 0)
  return x === null ? null : cellKey(x)
}

export function useHoverDock({ data, layout, hover = 'box', dock = {}, customHover }: HoverDockProps, container: RefObject<HTMLElement | null>): HoverDock {
  const noHover = useMatchMedia('(hover: none)')
  const docked = !customHover && (hover === 'dock' || (hover === 'auto' && noHover))
  const horizontal = useMemo(() => data.length > 0 && data.every(t => t.type === 'bar' && t.orientation === 'h'), [data])
  const table = useMemo(() => docked ? figureTable(data, layout) : null, [docked, data, layout])
  const colors = useMemo(() => docked ? traceColors(data, (layout as { colorway?: string[] } | undefined)?.colorway) : [], [docked, data, layout])
  // the legend's order: a stack top-first (`stackTraceorder`), or the layout's `traceorder`
  const reversed = useMemo(() => {
    const lay = (layout ?? {}) as { legend?: { traceorder?: string } }
    return !!(lay.legend?.traceorder ?? stackTraceorder(data as readonly StackOrderTrace[], lay))?.includes('reversed')
  }, [data, layout])
  const [hovered, setHovered] = useState<string | null>(null)
  const [pinned, setPinned] = useState<string | null>(null)
  const unpin = useCallback(() => setPinned(null), [])
  const lastClick = useRef<{ k: string, at: number } | null>(null)
  // (a click on plotly's chart ends on its drag cover, on `<body>`; a click outside clears the hover too, which a
  // pointer that left from over plotly's drag cover may not have)
  const dismiss = useCallback(() => { setPinned(null); setHovered(null) }, [])
  useOutsideDismiss(docked && pinned !== null, dismiss, target => !!container.current?.contains(target) || !!target.closest('.dragcover'))

  const handlers = useMemo<CustomHoverHandlers>(() => ({
    handleHover: event => {
      const k = eventKey(data, event)
      if (k === null) return
      // a scrub (touch: 'scrub') moves the pin; a mouse hovers; a touch device's other hovers (after a tap) are noise
      if (event.event?.pointerType === 'touch') setPinned(k)
      else if (!noHover) setHovered(k)
    },
    handleUnhover: () => { if (!noHover) setHovered(null) },
    handleClick: event => {
      const k = eventKey(data, event)
      if (k === null) return
      // stock plotly (2.x) clicks twice per tap: from the touch, then from the browser's emulated mouse events
      const now = Date.now()
      const last = lastClick.current
      lastClick.current = { k, at: now }
      if (last?.k === k && now - last.at < REPEAT_MS) return
      setPinned(p => p === k ? null : k)
    },
    dismiss: () => setHovered(null),
    // (not where the pointer is still over the chart: plotly's drag cover, over it from a click's mousedown to its
    // mouseup, leaves it, and plotly doesn't hover the same point again after)
    handleMouseLeave: (e?: { clientX?: number, clientY?: number }) => {
      const r = container.current?.getBoundingClientRect()
      const { clientX: x, clientY: y } = e ?? {}
      if (r && x !== undefined && y !== undefined && x > r.left && x < r.right && y > r.top && y < r.bottom) return
      setHovered(null)
    },
  }), [data, noHover, container])

  if (!docked || !table) return { hovermode: horizontal ? 'closest' : 'x', node: null }

  const key = pinned ?? hovered
  const row = key === null ? undefined : table.rows.find(r => r[0] !== null && cellKey(r[0]) === key)
  const format = table.format ?? formatCell
  const readout: DockReadout | null = row ? {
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
  const node = (
    <div
      className={['pltly-dock', dock.className].filter(Boolean).join(' ')}
      data-pltly-keep-pin=""
      data-pinned={readout?.pinned ? '' : undefined}
      role="region"
      aria-label="Chart readout"
      style={{
        position: 'relative', boxSizing: 'border-box', height: 'var(--pltly-dock-height, 6.6em)', overflow: 'auto',
        margin: '0.25em 0', padding: '0.3em 0.6em', border: `1px solid ${BORDER}`, borderRadius: 4, fontSize: '0.85em',
        lineHeight: 1.4, fontVariantNumeric: 'tabular-nums', ...dock.style,
      }}
    >
      {readout
        ? dock.render ? dock.render(readout) : <DockRows readout={readout} />
        : <div className="pltly-dock-rest" style={dock.rest ? undefined : { opacity: 0.6 }}>{dock.rest ?? hint}</div>}
      {readout?.pinned && (
        <button
          type="button" className="pltly-dock-unpin" aria-label="Unpin" onClick={unpin}
          style={{ position: 'absolute', top: '0.2em', right: '0.3em', background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', font: 'inherit', fontSize: '1.1em', lineHeight: 1, padding: '0.1em 0.3em', opacity: 0.7 }}
        >
          ×
        </button>
      )}
    </div>
  )
  return { customHover: handlers, hovermode: horizontal ? 'closest' : 'x', node }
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
