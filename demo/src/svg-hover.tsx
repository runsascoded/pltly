// Backend hover parity: the same `<Plot>` props rendered by the plotly backend and by
// `<Plot backend={SvgBackend}>`. With `?fixture=<id>&backend=<plotly|svg>` only that plot renders (what
// `e2e/svg-hover-parity.spec.ts` drives); otherwise every fixture renders side by side for hovering
// by hand. Exposes `window.hoverSnapshot(id, backend)`, `window.hoverTargets(id)` (plotly side) and
// `window.hoverLogs` (`onHover` / `onUnhover` calls per `<id>:<backend>`).
import './page-theme'
import { useCallback, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Plot, PlotlyProvider } from 'pltly/react'
import { HOVER_FIXTURES, type HoverFixture } from './hover-configs'
import { hoverFromPlotly, hoverFromSvg, type HoverC } from './hover-compare'
import type { Pt } from './svg-compare'

import { BACKENDS, type Backend } from './backends'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const loadPlotly = () => import('plotly-under-test' as string).then((m: any) => m.default ?? m)

export interface EventPointC { curveNumber: number, pointNumber: number | number[], x: unknown, y: unknown, z?: unknown, customdata?: unknown, binNumber?: number, pointNumbers?: number[] }
export interface HoverLogEntry { type: 'hover' | 'unhover', points: EventPointC[] }
export interface HoverSnapshot {
  /** Currently hovered points, as the events report them (`onHover` since the last `onUnhover`). */
  points: EventPointC[]
  hover: HoverC
}

declare global {
  interface Window {
    hoverLogs: Record<string, HoverLogEntry[]>
    hoverSnapshot: (id: string, backend: Backend) => HoverSnapshot
    /** Plot-area-relative pixel positions of trace 0's first points and the midpoints between them; the main plot
     *  area's size; other plot areas (stacked panels), relative to it. */
    hoverTargets: (id: string) => { points: Pt[], plot: { width: number, height: number }, others: { x: number, y: number, width: number, height: number }[] }
    /** Number of hover elements drawn (labels, spikes). */
    hoverParts: (id: string, backend: Backend) => number
    plotlyVersion?: string
  }
}
window.hoverLogs = {}
const current: Record<string, EventPointC[]> = {}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const pointsOf = (e: any): EventPointC[] => (e.points ?? []).map((p: any) => {
  const out: EventPointC = { curveNumber: p.curveNumber, pointNumber: p.pointNumber, x: p.x, y: p.y }
  if (p.z !== undefined) out.z = p.z
  if (p.customdata !== undefined) out.customdata = p.customdata
  // a histogram's bin, and the data in it
  if (p.binNumber !== undefined) Object.assign(out, { binNumber: p.binNumber, pointNumbers: p.pointNumbers })
  return out
})

const rootOf = (id: string, backend: Backend) => {
  const root = document.querySelector(`[data-plot="${id}"][data-backend="${backend}"]`)
  if (!root) throw new Error(`no plot ${id}/${backend}`)
  return root
}

window.hoverSnapshot = (id, backend) => {
  const root = rootOf(id, backend)
  return {
    points: current[`${id}:${backend}`] ?? [],
    hover: backend === 'plotly' ? hoverFromPlotly(root.querySelector('.js-plotly-plot')) : hoverFromSvg(root),
  }
}

window.hoverParts = (id, backend) => {
  const root = rootOf(id, backend)
  return root.querySelectorAll(backend === 'plotly' ? '.hoverlayer > *' : '.pltly-hover > *').length
}

window.hoverTargets = id => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const gd = rootOf(id, 'plotly').querySelector('.js-plotly-plot') as any
  const fl = gd._fullLayout
  const xa = fl.xaxis
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cd = (gd.calcdata as any[][]).find(c => c[0].trace.visible === true)!
  const trace = cd[0].trace
  const ya = trace.yaxis === 'y2' ? fl.yaxis2 : fl.yaxis
  const isH = trace.type === 'bar' && trace.orientation === 'h'
  const mainY = fl.yaxis ?? fl.yaxis2
  // the other plot areas (stacked or side by side), relative to the main one
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const others = (fl._subplots.cartesian as string[]).filter(sp => !fl._plots[sp].mainplot).slice(1).map((sp: any) => {
    const p = fl._plots[sp]
    return { x: p.xaxis._offset - xa._offset, y: p.yaxis._offset - mainY._offset, width: p.xaxis._length, height: p.yaxis._length }
  })
  // a bar's end, clipped (on a log size axis, a zero's is far off the plot) to the plot area
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const end = (a: any, v: number) => Math.min(Math.max(a.c2p(v, true), 0), a._length)
  // a heatmap's: a few cells' centers (missing ones too), between its bounds
  if (trace.type === 'heatmap') {
    const { x: xb, y: yb } = cd[0] as { x: number[], y: number[] }
    const [m, n] = [yb.length - 1, xb.length - 1]
    const cells = [[0, 0], [0, n - 1], [m - 1, 0], [m - 1, n - 1], [m >> 1, n >> 1], [1, 2], [2, 1], [3, 3]].filter(([j, i]) => j < m && i < n)
    const pts: Pt[] = cells.map(([j, i]) => [xa.c2p((xb[i] + xb[i + 1]) / 2), ya.c2p((yb[j] + yb[j + 1]) / 2)])
    const mids: Pt[] = pts.slice(1).map((p, i) => [(p[0] + pts[i][0]) / 2, (p[1] + pts[i][1]) / 2])
    return { points: [...pts, ...mids], plot: { width: xa._length, height: fl.yaxis._length }, others }
  }
  // (a `scattergl`'s calcdata is one entry; its points are in the stash)
  const cdPoints = trace.type === 'scattergl' ? Array.from(cd[0].t.x as number[], (v, i) => ({ x: v, y: cd[0].t.y[i] })) : cd
  const pts: Pt[] = cdPoints
    .filter(di => typeof di.x === 'number' && typeof di.y === 'number')
    .slice(0, 6)
    .map(di => trace.type === 'bar'
      ? (isH ? [end(xa, di.x) / 2, ya.c2p(di.p)] : [xa.c2p(di.p), (end(ya, di.y) + ya._length) / 2])
      : [xa.c2p(di.x), ya.c2p(di.y)])
  const mids: Pt[] = pts.slice(1).map((p, i) => [(p[0] + pts[i][0]) / 2, (p[1] + pts[i][1]) / 2])
  return { points: [...pts, ...mids], plot: { width: xa._length, height: mainY._length }, others }
}

function Panel({ fx, backend }: { fx: HoverFixture, backend: Backend }) {
  const key = `${fx.id}:${backend}`
  const [last, setLast] = useState<string>('')
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const onHover = useCallback((e: any) => {
    const points = pointsOf(e)
    ;(window.hoverLogs[key] ??= []).push({ type: 'hover', points })
    current[key] = points
    setLast(points.map(p => `${p.curveNumber}:${p.pointNumber}`).join(' '))
  }, [key])
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const onUnhover = useCallback((e: any) => {
    ;(window.hoverLogs[key] ??= []).push({ type: 'unhover', points: pointsOf(e) })
    current[key] = []
    setLast('')
  }, [key])
  return (
    <div className="panel">
      <div className="tag">{backend === 'plotly' ? 'plotly backend' : 'backend={SvgBackend}'}</div>
      <div data-plot={fx.id} data-backend={backend} style={{ width: fx.width ?? 600, maxWidth: '100%' }}>
        <Plot {...fx.props} backend={BACKENDS[backend]} onHover={onHover} onUnhover={onUnhover} />
      </div>
      <div className="log">onHover: {last || '—'}</div>
    </div>
  )
}

function App() {
  const params = new URLSearchParams(location.search)
  const only = params.get('fixture')
  const onlyBackend = params.get('backend') as Backend | null
  const [version, setVersion] = useState<string | null>(null)
  useEffect(() => { loadPlotly().then(P => { window.plotlyVersion = P.version; setVersion(P.version) }) }, [])
  const fixtures = only ? HOVER_FIXTURES.filter(f => f.id === only) : HOVER_FIXTURES
  const backends: Backend[] = onlyBackend ? [onlyBackend] : ['plotly', 'svg']
  return (
    <PlotlyProvider loader={loadPlotly}>
      <h1>pltly: plotly backend vs <code>{'backend={SvgBackend}'}</code>, hover labels + spikes</h1>
      <p className="intro">
        Each case renders the same <code>&lt;Plot&gt;</code> props twice; hover either side and compare the labels,
        unified boxes and spikes. Parity is asserted by <code>e2e/svg-hover-parity.spec.ts</code>. Comparing against
        plotly <strong>{version ?? '…'}</strong> (set <code>PLOTLY_UNDER_TEST</code> to review against the fork).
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
