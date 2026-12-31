// Backend interaction parity: the same `<Plot>` props rendered by the plotly backend and by
// `<Plot backend={SvgBackend}>`. With `?fixture=<id>[,<id>…]&backend=<plotly|svg>` only those plots render (what
// `e2e/svg-interaction-parity.spec.ts` drives); otherwise every fixture renders side by side for
// hovering/clicking by hand. Exposes `window.interactState(id, backend)` and
// `window.interactLogs` (`onActiveTraceChange` calls per `<id>:<backend>`) and
// `window.annotationLogs` (annotation events, as `'<event> <index>'`).
import './page-theme'
import { Component, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { LegendItem, Plot, PlotlyProvider, useTraceHighlight, type PlotProps, type XRange } from 'pltly/react'
import { DEFAULT_COLORWAY, type TableCell } from 'pltly/core'
import { FIXTURES, type InteractFixture } from './interact-fixtures'
import { normColor } from './svg-compare'

import { BACKENDS, type Backend } from './backends'
import { alignIcon, eyeIcon, figureOf, type CellRef, type CellsShown, type HeatmapBand, type HeatmapPicks, type PointRef, type ColorbarHoverEvent, type Figure, type Layout, type LegendButtons } from 'pltly/svg'
import type { ToImageOpts } from 'pltly/svg/static'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const loadPlotly = () => import('plotly-under-test' as string).then((m: any) => m.default ?? m)

declare global {
  interface Window {
    interactLogs: Record<string, (string | null)[]>
    annotationLogs: Record<string, string[]>
    /** `onRelayout` updates per `<id>:<backend>`. */
    relayoutLogs: Record<string, Record<string, unknown>[]>
    /** `onError` calls per `<id>:<backend>`, as `'<name>: <message>'`. */
    errorLogs: Record<string, string[]>
    /** `onXRangeChange` calls per `<id>:<backend>`: numbers, `Date`s as `'Date <local wall clock>'`, or `null`. */
    xRangeLogs: Record<string, ((number | string)[] | null)[]>
    /** `touch-*` fixtures' `onHover` calls per `<id>:<backend>`: the first point's x. */
    touchHoverLogs: Record<string, unknown[]>
    /** `onLegendItem` events (`<kind> <target> <trace>`) and `onHiddenTracesChange` calls (`hidden: <names>`) */
    legendItemLogs: Record<string, string[]>
    colorbarLogs: Record<string, (string | null)[]>
    /** Heatmaps': `onClick`'s first point (`[x, y]`), and `onCellsChange`'s cells (`row,column`, or `null`) */
    clickLogs: Record<string, unknown[][]>
    cellsLogs: Record<string, { hovered: string | null, pinned: string | null }[]>
    pinLogs: Record<string, (string | null)[]>
    pinPointLogs: Record<string, (string | null)[]>
    /** Docks': `onPinnedXChange`'s x's */
    pinXLogs: Record<string, TableCell[]>
    /** `datatable`'s: `onOpenChange`'s */
    tableOpenLogs: Record<string, boolean[]>
    picksLogs: Record<string, (string | null)[]>
    bandLogs: Record<string, (string | null)[]>
    interactState: (id: string, backend: Backend) => InteractState
    /** JSON of a fixture's `data` prop, including `_`-prefixed keys (to catch in-place mutation). */
    interactDataJson: (id: string) => string
    /** A fixture's SVG plot as an image (`figureOf` + `toImage`), with `layout` merged into its figure's. */
    exportPlot: (id: string, opts: ToImageOpts, layout?: Layout) => Promise<{ url: string, figure: Figure }>
    plotlyVersion?: string
  }
}
window.interactLogs = {}
window.annotationLogs = {}
window.relayoutLogs = {}
window.errorLogs = {}
window.xRangeLogs = {}
window.touchHoverLogs = {}
window.legendItemLogs = {}
window.colorbarLogs = {}
window.clickLogs = {}
window.cellsLogs = {}
window.pinLogs = {}
window.pinPointLogs = {}
window.pinXLogs = {}
window.tableOpenLogs = {}
window.picksLogs = {}
window.bandLogs = {}

/** A `Date`'s local wall clock, as plotly's date strings write it (with ms). */
const wallClock = (d: Date) => {
  const p = (n: number, w = 2) => String(n).padStart(w, '0')
  return `${p(d.getFullYear(), 4)}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)}`
}
window.exportPlot = async (id, opts, layout) => {
  const figure = figureOf(document.querySelector(`[data-plot="${id}"][data-backend="svg"]`))
  if (!figure) throw new Error(`no SVG plot ${id}`)
  const { toImage } = await import('pltly/svg/static')
  return { url: await toImage({ ...figure, layout: { ...figure.layout, ...layout } }, opts), figure }
}

export interface TraceState {
  drawn: boolean
  opacity: number
  lineColor: string | null
  lineWidth: number | null
  fill: string | null
  /** First bar's pixel width (2 dp). */
  barWidth: number | null
}
export interface LegendItemState { name: string, opacity: number, symbolOpacity: number, bold: boolean }
export interface AxisState {
  range: [number, number]
  labels: string[]
  /** What `fadeInactiveAxis` dims (tick labels, gridlines, title; 1 where there are none). */
  opacity: { labels: number, grid: number, title: number }
}
export interface InteractState {
  traces: TraceState[]
  legend: LegendItemState[]
  x: AxisState
  x2: AxisState | null
  y: AxisState
  y2: AxisState | null
}

const opacityOf = (el: Element | null | undefined, attr = false) => parseFloat((attr ? el?.getAttribute('opacity') : (el as SVGElement | null)?.style.opacity) || '1')
const r2 = (v: number) => Math.round(v * 100) / 100

// eslint-disable-next-line @typescript-eslint/no-explicit-any
/** `traces` at least `n` long (`linkedTraces` adds more), with any not drawn filled in. */
const allTraces = (traces: TraceState[], n: number): TraceState[] =>
  Array.from({ length: Math.max(n, traces.length) }, (_, i) => traces[i] ?? { drawn: false, opacity: 1, lineColor: null, lineWidth: null, fill: null, barWidth: null })

function plotlyState(root: Element, n: number): InteractState {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const gd = root.querySelector('.js-plotly-plot') as any
  const traces: TraceState[] = []
  root.querySelectorAll('.scatterlayer .trace, .barlayer .trace.bars').forEach(el => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { index: i, meta } = (el as any).__data__[0].trace as { index: number, meta?: unknown }
    // (`legend.showall`'s "Hide all" is a trace of no data on plotly, for its legend item)
    if (meta === 'pltly-legend-showall') return
    const line = el.querySelector('path.js-line') as SVGPathElement | null
    const bar = el.querySelector('g.point > path') as SVGPathElement | null
    const m = bar && /^M([-\d.]+),[-\d.]+V[-\d.]+H([-\d.]+)V/.exec(bar.getAttribute('d') ?? '')
    traces[i] = {
      drawn: true,
      opacity: opacityOf(el),
      lineColor: line ? normColor(line.style.stroke) : null,
      lineWidth: line ? parseFloat(line.style.strokeWidth) : null,
      fill: bar ? normColor(bar.style.fill) : null,
      barWidth: m ? r2(Math.abs(parseFloat(m[2]) - parseFloat(m[1]))) : null,
    }
  })
  // (the main legend: `x unified` hover draws a mock legend in `.hoverlayer`)
  const legend = Array.from(root.querySelectorAll('.infolayer .legend .traces')).map(tr => {
    const text = tr.querySelector('.legendtext') as SVGTextElement
    return { name: text.textContent ?? '', opacity: opacityOf(tr), symbolOpacity: opacityOf(tr.querySelector('g.layers')), bold: !!text.style.fontWeight && text.style.fontWeight !== 'normal' && text.style.fontWeight !== '400' }
  })
  const axis = (id: 'x' | 'x2' | 'y' | 'y2'): AxisState => {
    const ya = gd._fullLayout[{ x: 'xaxis', x2: 'xaxis2', y: 'yaxis', y2: 'yaxis2' }[id]]
    return {
      range: [ya._rl[0], ya._rl[1]],
      // the labels drawn: not those `ticklabeloverflow` hid (`display: none` in the fork (3.3.1), `opacity: 0` in stock
      // 2.35.3), which the SVG backend leaves out
      labels: Array.from(root.querySelectorAll(`g.${id}tick`))
        .filter(g => {
          const t = g.querySelector('text') as SVGTextElement | null
          return t?.style.display !== 'none' && t?.style.opacity !== '0'
        })
        .map(g => (g as unknown as { __data__: { text: string } }).__data__.text),
      opacity: { labels: opacityOf(root.querySelector(`g.${id}tick`)), grid: opacityOf(root.querySelector(`path.${id}grid`)), title: opacityOf(root.querySelector(`.g-${id}title`)) },
    }
  }
  return { traces: allTraces(traces, n), legend, x: axis('x'), x2: gd._fullLayout.xaxis2 ? axis('x2') : null, y: axis('y'), y2: gd._fullLayout.yaxis2 ? axis('y2') : null }
}

function svgState(root: Element, n: number): InteractState {
  const traces: TraceState[] = []
  root.querySelectorAll('g.pltly-scatter, g.pltly-bars').forEach(el => {
    const i = Number(el.getAttribute('data-trace'))
    const line = el.querySelector('polyline')
    const bar = el.querySelector('rect')
    traces[i] = {
      drawn: true,
      opacity: opacityOf(el, true),
      lineColor: line ? normColor(line.getAttribute('stroke')) : null,
      lineWidth: line ? parseFloat(line.getAttribute('stroke-width')!) : null,
      fill: bar ? normColor(bar.getAttribute('fill')) : null,
      barWidth: bar ? r2(parseFloat(bar.getAttribute('width')!)) : null,
    }
  })
  const legend = Array.from(root.querySelectorAll('.pltly-legend-item')).map(it => {
    const text = it.querySelector('text')!
    const w = text.getAttribute('font-weight')
    return { name: text.textContent ?? '', opacity: opacityOf(it, true), symbolOpacity: opacityOf(it.querySelector('.pltly-legend-symbol'), true), bold: !!w && w !== 'normal' && w !== '400' }
  })
  const axis = (id: 'x' | 'x2' | 'y' | 'y2'): AxisState => {
    const g = root.querySelector(`g.pltly-${id}axis`)!
    const [r0, r1] = g.getAttribute('data-range')!.split(',').map(Number)
    const labels = Array.from(g.querySelectorAll('text:not(.pltly-axis-title)')).map(t => Array.from(t.childNodes).map(c => c.textContent).join('<br>'))
    const faded = opacityOf(g.querySelector('.pltly-axis-labels'), true)
    return {
      range: [r0, r1],
      labels,
      opacity: { labels: labels.length ? faded : 1, grid: opacityOf(root.querySelector(`.pltly-${id}grid`), true), title: g.querySelector('.pltly-axis-title') ? faded : 1 },
    }
  }
  return { traces: allTraces(traces, n), legend, x: axis('x'), x2: root.querySelector('g.pltly-x2axis') ? axis('x2') : null, y: axis('y'), y2: root.querySelector('g.pltly-y2axis') ? axis('y2') : null }
}

window.interactDataJson = id => {
  const fx = FIXTURES.find(f => f.id === id)
  if (!fx) throw new Error(`no fixture ${id}`)
  return JSON.stringify(fx.props.data)
}

window.interactState = (id, backend) => {
  const fx = FIXTURES.find(f => f.id === id)
  if (!fx) throw new Error(`no fixture ${id}`)
  const root = document.querySelector(`[data-plot="${id}"][data-backend="${backend}"]`)
  if (!root) throw new Error(`no plot ${id}/${backend}`)
  return backend === 'plotly' ? plotlyState(root, fx.props.data.length) : svgState(root, fx.props.data.length)
}

/** The app's error boundary, around each panel's plot: what `onError={false}` throws to. */
class AppBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) { return { error } }
  render() {
    const { error } = this.state
    return error ? <div className="app-error">{`app's error boundary: ${error.name}: ${error.message}`}</div> : this.props.children
  }
}

/** `&controls`: controls under each chart (`.page-controls`) */
const withControls = new URLSearchParams(location.search).has('controls')

function Panel({ fx, backend }: { fx: InteractFixture, backend: Backend }) {
  const key = `${fx.id}:${backend}`
  // (`?n=`: start at a "next" view)
  const [n, setN] = useState(() => Number(new URLSearchParams(location.search).get('n') ?? 0))
  const props = useMemo(() => fx.next && n ? fx.next(fx.props, n) : fx.props, [fx, n])
  const [log, setLog] = useState<(string | null)[]>([])
  const onActiveTraceChange = useCallback((name: string | null) => {
    ;(window.interactLogs[key] ??= []).push(name)
    setLog(l => [...l, name])
  }, [key])
  const [annotationLog, setAnnotationLog] = useState<string[]>([])
  const annotationHandlers = useMemo(() => {
    if (!fx.props.layout?.annotations) return undefined
    const log = (event: string) => ({ index, annotation }: { index: number, annotation: { text?: string } }) => {
      const entry = `${event} ${index} (${annotation.text})`
      ;(window.annotationLogs[key] ??= []).push(entry)
      setAnnotationLog(l => [...l, entry])
    }
    return { onClickAnnotation: log('click'), onHoverAnnotation: log('hover'), onUnhoverAnnotation: log('unhover') }
  }, [fx, key])
  const [relayoutLog, setRelayoutLog] = useState<string[]>([])
  const onRelayout = useMemo(() => fx.props.layout?.dragmode !== 'pan' && !/^(zoom|dblclick)/.test(fx.id) && !fx.xRange && !fx.picks ? undefined : (update: object) => {
    ;(window.relayoutLogs[key] ??= []).push(update as Record<string, unknown>)
    setRelayoutLog(l => [...l, JSON.stringify(update)])
  }, [fx, key])
  const [xRange, setXRange] = useState(fx.xRange?.initial)
  const [xRangeLog, setXRangeLog] = useState<string[]>([])
  const onXRangeChange = useMemo(() => fx.xRange && ((range: XRange | null) => {
    const entry = range && range.map(v => v instanceof Date ? `Date ${wallClock(v)}` : v)
    ;(window.xRangeLogs[key] ??= []).push(entry)
    setXRangeLog(l => [...l, JSON.stringify(entry)])
    setXRange(fx.xRange!.snap ? fx.xRange!.snap(range) : range)
  }), [fx, key])
  const onHover = useMemo(() => fx.id.startsWith('touch-') || fx.id.startsWith('heatmap-') || fx.id.startsWith('dock') ? (e: { points: { x: unknown, y: unknown }[] }) => {
    const p = e.points[0]
    ;(window.touchHoverLogs[key] ??= []).push(fx.id.startsWith('heatmap-') ? [p?.x, p?.y] : p?.x)
  } : undefined, [fx, key])
  // heatmaps' and docks': clicks; heatmaps': the cells shown (`<SvgBackend onCellsChange>`)
  const cellHandlers = useMemo(() => ({
    ...(fx.id.startsWith('heatmap-') || fx.id.startsWith('dock')) && {
      onClick: (e: { points: { x: unknown, y: unknown }[] }) => { (window.clickLogs[key] ??= []).push([e.points[0]?.x, e.points[0]?.y]) },
    },
    ...fx.id.startsWith('heatmap-') && {
      onCellsChange: ({ hovered, pinned }: CellsShown) => {
        (window.cellsLogs[key] ??= []).push({ hovered: hovered && hovered.cell.join(','), pinned: pinned && pinned.cell.join(',') })
      },
    },
  }), [fx, key])
  // the app's pinned cell and points (`fx.pin`), as it asks for them; "next" moves them with their day
  const [pin, setPin] = useState<CellRef | null>(null)
  const [pinPoints, setPinPoints] = useState<readonly PointRef[] | null>(null)
  const [pinLog, setPinLog] = useState<string[]>([])
  const pinHandlers = useMemo(() => fx.pin && {
    pinnedCell: pin,
    onPinnedCellChange: (c: CellRef | null) => {
      const entry = c && c.cell.join(',')
      ;(window.pinLogs[key] ??= []).push(entry)
      setPinLog(l => [...l, `cell ${entry}`])
      setPin(c)
    },
    pinnedPoints: pinPoints,
    onPinnedPointsChange: (ps: readonly PointRef[] | null) => {
      const entry = ps && ps.map(p => `${p.trace}.${p.index}`).join(' ')
      ;(window.pinPointLogs[key] ??= []).push(entry)
      setPinLog(l => [...l, `points ${entry}`])
      setPinPoints(ps)
    },
  }, [fx, key, pin, pinPoints])
  const next = () => {
    setN(n => n + 1)
    if (fx.pin) {
      setPin(p => p && fx.pin!.shift(p))
      setPinPoints(ps => ps && ps.map(fx.pin!.shiftPoint))
    }
  }
  // docks': the pinned x, as it's asked for (`onPinnedXChange`); with `fx.pinX`, the app's, by its rule
  const [pinX, setPinX] = useState<TableCell>(null)
  const [pinXLog, setPinXLog] = useState<string[]>([])
  const pinXHandlers = useMemo(() => fx.id.startsWith('dock') ? {
    ...fx.pinX && { pinnedX: pinX },
    onPinnedXChange: (x: TableCell) => {
      ;(window.pinXLogs[key] ??= []).push(x)
      setPinXLog(l => [...l, String(x)])
      if (fx.pinX) setPinX(fx.pinX.snap(x))
    },
  } : undefined, [fx, key, pinX])
  // `datatable`'s: whether the table shows, as it's asked for (`onOpenChange`); with `fx.tableOpen`, the app's
  const [tableOpen, setTableOpen] = useState(false)
  const [tableLog, setTableLog] = useState<boolean[]>([])
  const datatableProp = useMemo(() => {
    const dt = props.datatable
    if (!dt) return undefined
    return {
      ...dt === true ? {} : dt,
      ...fx.tableOpen && { open: tableOpen },
      onOpenChange: (open: boolean) => {
        ;(window.tableOpenLogs[key] ??= []).push(open)
        setTableLog(l => [...l, open])
        if (fx.tableOpen) setTableOpen(open)
      },
    }
  }, [fx, key, props.datatable, tableOpen])
  // the app's picked rows and columns (`fx.picks`), as it asks for them, and the row or column hovered on its own
  const [picks, setPicks] = useState<HeatmapPicks | null>(null)
  const [picksLog, setPicksLog] = useState<string[]>([])
  const picksHandlers = useMemo(() => fx.picks && {
    picks,
    onPicksChange: (p: HeatmapPicks | null) => {
      const entry = p && `rows ${p.rows.join(',')}; cols ${p.cols.join(',')}`
      ;(window.picksLogs[key] ??= []).push(entry)
      setPicksLog(l => [...l, String(entry)])
      setPicks(p)
    },
    onBandHover: (b: HeatmapBand | null) => { (window.bandLogs[key] ??= []).push(b && `${b.part} ${b.index}`) },
  }, [fx, key, picks])
  const [errorLog, setErrorLog] = useState<string[]>([])
  const onError = useCallback((e: Error) => {
    const entry = `${e.name}: ${e.message}`
    ;(window.errorLogs[key] ??= []).push(entry)
    setErrorLog(l => [...l, entry])
  }, [key])
  const [legendLog, setLegendLog] = useState<string[]>([])
  const pushLegend = useCallback((entry: string) => {
    ;(window.legendItemLogs[key] ??= []).push(entry)
    setLegendLog(l => [...l.slice(-5), entry])
  }, [key])
  const legendHandlers = useMemo(() => {
    if (!fx.legendEvents || fx.customLegend) return undefined
    const push = pushLegend
    return {
      onLegendItem: (e: Parameters<NonNullable<PlotProps['onLegendItem']>>[0]) => {
        push(`${e.kind} ${e.target}${e.button === undefined ? '' : `:${e.button}`} ${e.trace}${e.shape === undefined ? '' : ` (shape ${e.shape}, curve ${e.curveNumber})`}`)
        if (e.kind === 'click' && e.target === fx.legendVeto) return false
      },
      onHiddenTracesChange: (names: string[]) => push(`hidden: ${names.join(', ')}`),
    }
  }, [fx, pushLegend])
  // `onColorbarHover`: each value, its range and count (rounded), or `null`
  const [colorbarLog, setColorbarLog] = useState<(string | null)[]>([])
  const onColorbarHover = useMemo(() => fx.colorbarEvents && ((e: ColorbarHoverEvent | null) => {
    const r2 = (v: number) => Math.round(v * 100) / 100
    const entry = e && `${e.curveNumber}: ${r2(e.z)} [${e.range.map(r2).join(', ')}] ${e.cells} cells`
    ;(window.colorbarLogs[key] ??= []).push(entry)
    setColorbarLog(l => [...l.slice(-5), entry])
  }), [fx, key])
  // `legendButtons`: the eye toggles (built in); "align" is the page's (one item at a time), and the label's
  const [aligned, setAligned] = useState<string | null>(null)
  const legendButtons = useMemo((): LegendButtons | undefined => fx.legendButtons && {
    buttons: [
      { key: 'marks', label: 'marks', icon: eyeIcon, click: 'toggle', tip: i => i.hidden ? `Mark ${i.trace} on each row` : `Hide ${i.trace}'s marks` },
      {
        key: 'align',
        label: 'line up',
        icon: alignIcon,
        pressed: i => i.trace === aligned,
        onClick: i => {
          const next = aligned === i.trace ? null : i.trace
          setAligned(next)
          pushLegend(`aligned: ${next ?? 'by date'}`)
        },
        tip: i => i.trace === aligned ? 'Back to columns by date' : `Line the rows up on ${i.trace}`,
      },
    ],
    label: 'align',
  }, [fx, aligned, pushLegend])
  const names = useMemo(() => props.data.map(t => (t as { name?: string }).name ?? ''), [props.data])
  const highlight = useTraceHighlight(names)
  // `customLegend: 'targets'`: the swatch toggles (`hiddenTraces`), the label pins
  const [hidden, setHidden] = useState<string[]>([])
  const onTarget = (name: string) => (target: 'swatch' | 'label', kind: 'click' | 'hover' | 'unhover') => {
    pushLegend(`${kind} ${target} ${name}`)
    if (target === 'label' && kind !== 'click') highlight.setHoverTrace(kind === 'hover' ? name : null)
    if (kind !== 'click') return
    if (target === 'label') { highlight.togglePin(name); return }
    const next = hidden.includes(name) ? hidden.filter(n => n !== name) : [...hidden, name]
    setHidden(next)
    pushLegend(`hidden: ${next.join(', ')}`)
  }
  return (
    <div className="panel">
      <div className="tag">{backend === 'plotly' ? 'plotly backend' : 'backend={SvgBackend}'}</div>
      <div data-plot={fx.id} data-backend={backend} style={{ width: fx.width ?? 600, maxWidth: '100%' }}>
        <AppBoundary>
          <Plot {...props} {...fx.inlineData && { data: [...props.data] }} backend={BACKENDS[backend]} onActiveTraceChange={onActiveTraceChange} onRelayout={onRelayout} onHover={onHover} {...!fx.ownOnError && { onError }} {...annotationHandlers} {...fx.customLegend && { highlight }} {...fx.legendItem && { legendItem: fx.legendItem } as object} {...legendButtons && { legendButtons } as object} {...fx.xRange && { xRange, onXRangeChange }} {...legendHandlers} {...fx.customLegend === 'targets' && { hiddenTraces: hidden }} {...onColorbarHover && { onColorbarHover }} {...cellHandlers as object} {...pinHandlers as object} {...pinXHandlers} {...picksHandlers as object} {...datatableProp && { datatable: datatableProp }} />
        </AppBoundary>
      </div>
      {fx.customLegend === true && (
        <div className="custom-legend">
          {names.map(name => <button key={name} data-legend-button={name} {...highlight.handlers(name)}>{name}</button>)}
        </div>
      )}
      {fx.customLegend === 'targets' && (
        <div className="custom-legend">
          {names.map((name, i) => (
            <LegendItem
              key={name}
              type="line"
              color={(props.data[i] as { line?: { color?: string } }).line?.color ?? DEFAULT_COLORWAY[i % DEFAULT_COLORWAY.length]}
              label={name}
              hidden={hidden.includes(name)}
              pinned={highlight.pinnedTrace === name}
              faded={highlight.activeTrace !== null && highlight.activeTrace !== name}
              onTarget={onTarget(name)}
            />
          ))}
        </div>
      )}
      {/* (buttons: a click on one keeps a pin, `keepsPin`) */}
      {fx.next && <button className="next" onClick={next}>next ({n})</button>}
      {fx.tableOpen && <button className="app-table" onClick={() => setTableOpen(o => !o)}>{tableOpen ? 'hide' : 'show'} the table (the app)</button>}
      {fx.pinX && <button className="pin-x" onClick={() => setPinX(fx.pinX!.button)}>pin {fx.pinX.button}</button>}
      {fx.pin && <button className="pin-point" onClick={() => setPinPoints([{ trace: 1, index: 2 }])}>pin the line's 3rd point</button>}
      {/* `&controls`: an app's controls beside the chart: each keeps its pin (`keepsPin`), but those in a
          `[data-pltly-unpin]` region (and not marked `data-pltly-keep-pin` in it); text between them unpins */}
      {withControls && (
        <div className="page-controls">
          <button className="ctl-button">button</button>
          <label className="ctl-label"><input type="checkbox" /> checkbox</label>
          <span className="ctl-tab" role="tab" tabIndex={0}>tab</span>
          <span className="ctl-text">text</span>
          <span data-pltly-unpin="">
            <button className="ctl-unpin">unpins</button>
            <button className="ctl-unpin-keep" data-pltly-keep-pin="">keeps</button>
          </span>
        </div>
      )}
      {datatableProp && <div className="log table-log">onOpenChange: {tableLog.join(' → ')}{fx.tableOpen && ` (open: ${tableOpen})`}</div>}
      {pinXHandlers && <div className="log pin-x-log">onPinnedXChange: {pinXLog.join(' → ')}{fx.pinX && ` (pinnedX: ${pinX})`}</div>}
      {picksHandlers && <div className="log picks-log">onPicksChange: {picksLog.join(' → ')}</div>}
      {pinHandlers && <div className="log pin-log">onPinned…Change: {pinLog.join(' → ')} (pinnedCell: {pin ? pin.cell.join(',') : 'null'}, pinnedPoints: {pinPoints ? pinPoints.map(p => `${p.trace}.${p.index}`).join(' ') : 'null'})</div>}
      {onRelayout && <div className="log">onRelayout: {relayoutLog.join(' → ')}</div>}
      {onColorbarHover && <div className="log colorbar-log">onColorbarHover: {colorbarLog.map(e => e ?? 'null').join(' → ')}</div>}
      {onXRangeChange && <div className="log">onXRangeChange: {xRangeLog.join(' → ')} (xRange: {JSON.stringify(xRange)})</div>}
      {annotationHandlers && <div className="log">annotations: {annotationLog.join(' → ')}</div>}
      {errorLog.length > 0 && <div className="log">onError: {errorLog.join(' → ')}</div>}
      {fx.legendEvents && <div className="log legend-log">{fx.customLegend ? 'onTarget' : 'onLegendItem'}: {legendLog.join(' → ')}</div>}
      <div className="log">onActiveTraceChange: {log.map(v => v ?? 'null').join(' → ')}</div>
    </div>
  )
}

function App() {
  const params = new URLSearchParams(location.search)
  const only = params.get('fixture')
  const onlyBackend = params.get('backend') as Backend | null
  const [version, setVersion] = useState<string | null>(null)
  useEffect(() => { loadPlotly().then(P => { window.plotlyVersion = P.version; setVersion(P.version) }) }, [])
  const fixtures = only ? only.split(',').map(id => FIXTURES.find(f => f.id === id)!) : FIXTURES
  const backends: Backend[] = onlyBackend ? [onlyBackend] : ['plotly', 'svg']
  return (
    <PlotlyProvider loader={loadPlotly}>
      <h1>pltly: plotly backend vs <code>{'backend={SvgBackend}'}</code>, legend interactions</h1>
      <p className="intro">
        Each case renders the same <code>&lt;Plot&gt;</code> props twice. Hover, click (pin), click elsewhere (dismiss) on
        either side; the <code>onActiveTraceChange</code> log and the trace styling should match. Parity is asserted by
        <code> e2e/svg-interaction-parity.spec.ts</code>. Comparing against plotly <strong>{version ?? '…'}</strong>
        (set <code>PLOTLY_UNDER_TEST</code> to review against the fork). Clicks in one plot dismiss pins in the others,
        as with any two pltly plots on a page.
      </p>
      {fixtures.map(fx => (
        <div className="case" key={fx.id}>
          <h2>{fx.title} <code style={{ fontWeight: 400, color: '#999' }}>{fx.id}</code></h2>
          <p>{fx.note}</p>
          <div className="pair">
            {backends.map(b => <Panel key={b} fx={fx} backend={b} />)}
          </div>
        </div>
      ))}
    </PlotlyProvider>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
