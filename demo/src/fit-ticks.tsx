// `<Plot>`'s default x ticks on both backends: year and date axes that set no ticks get as many labels as fit, re-fit
// after a zoom or pan. URL params: `x` (`years` | `months` | `decades` | `days`), `w` (panel px), `fit=0` (`fitTicks`
// off), `drag` (`zoom` | `pan`: the axes zoom or pan, else they're fixed), `backend` (only that one).
import './page-theme'
import { useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import type { Layout, PlotData } from 'plotly.js'
import { Plot, PlotlyProvider } from 'pltly/react'

import { BACKENDS, type Backend } from './backends'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const loadPlotly = () => import('plotly-under-test' as string).then((m: any) => m.default ?? m)

type XKind = 'years' | 'months' | 'decades' | 'days'
type Drag = 'zoom' | 'pan' | 'fixed'

const iso = (y: number, m: number, d = 1) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
/** Each kind's x values: bars at each year, at each month's 1st, lines at each month's 1st over three decades, days. */
const XS: Record<XKind, (number | string)[]> = {
  years: Array.from({ length: 26 }, (_, i) => 2001 + i),
  months: Array.from({ length: 24 }, (_, i) => iso(2024 + Math.floor(i / 12), i % 12 + 1)),
  decades: Array.from({ length: 32 * 12 }, (_, i) => iso(1995 + Math.floor(i / 12), i % 12 + 1)),
  days: Array.from({ length: 120 }, (_, i) => new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10)),
}
const wave = (i: number, k: number) => 50 + 30 * Math.sin(i / 3 + k) + 10 * k

function traces(x: XKind): Partial<PlotData>[] {
  const xs = XS[x]
  const bars = x === 'years' || x === 'months'
  return ['Fatal', 'Injured'].map((name, k) => ({
    type: bars ? 'bar' : 'scatter',
    mode: bars ? undefined : 'lines',
    name,
    x: xs,
    y: xs.map((_, i) => wave(i, k)),
  }))
}

interface View { x: XKind, width: number, fit: boolean, drag: Drag }

function Panel({ backend, view }: { backend: Backend, view: View }) {
  const { x, width, fit, drag } = view
  const layout: Partial<Layout> = {
    barmode: 'stack',
    hovermode: 'x unified',
    margin: { t: 10, r: 10, l: 40, b: 30 },
    legend: { orientation: 'h', x: 0, y: 1, yanchor: 'bottom' },
    ...drag !== 'fixed' && { dragmode: drag },
    xaxis: { fixedrange: drag === 'fixed' },
    yaxis: { fixedrange: true },
  }
  return (
    <div className="panel">
      <p className="tag">{backend}</p>
      <div data-plot={backend} style={{ width, maxWidth: '100%' }}>
        <Plot backend={BACKENDS[backend]} data={traces(x)} layout={layout} fitTicks={fit} style={{ height: 240 }} />
      </div>
    </div>
  )
}

const params = new URLSearchParams(location.search)

function useParam<T extends string | number>(key: string, init: T, parse: (s: string) => T): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(() => { const s = params.get(key); return s === null ? init : parse(s) })
  return [value, v => {
    setValue(v)
    if (v === init) params.delete(key)
    else params.set(key, String(v))
    history.replaceState(null, '', `?${params}`)
  }]
}

function Seg<T extends string>({ name, options, value, onChange }: { name: string, options: [T, ReactNode][], value: T, onChange: (v: T) => void }) {
  return (
    <span className="seg" role="group" aria-label={name}>
      {options.map(([v, label]) => <button key={v} type="button" aria-label={v} aria-pressed={v === value} onClick={() => onChange(v)}>{label}</button>)}
    </span>
  )
}

function App() {
  const [x, setX] = useParam<XKind>('x', 'years', s => s as XKind)
  const [width, setWidth] = useParam('w', 600, Number)
  const [fit, setFit] = useParam<'1' | '0'>('fit', '1', s => s === '0' ? '0' : '1')
  const [drag, setDrag] = useParam<Drag>('drag', 'fixed', s => s as Drag)
  const only = params.get('backend') as Backend | null
  const view = { x, width, fit: fit === '1', drag }
  return (
    <PlotlyProvider loader={loadPlotly}>
      <h1>pltly: fitted ticks</h1>
      <p className="intro">
        <code>&lt;Plot&gt;</code>'s default x ticks: on year and date axes that set none, as many labels as fit, unrotated. Narrow the
        panels and they thin out; zoom or pan (on desktop) and they re-fit to the range shown. The unified hover box keeps the full value.
      </p>
      <div className="controls">
        <Seg name="x axis" options={[['years', 'Years'], ['months', 'Months'], ['decades', 'Decades'], ['days', 'Days']]} value={x} onChange={setX} />
        <Seg name="fit ticks" options={[['1', 'Fitted'], ['0', "plotly's"]]} value={fit} onChange={setFit} />
        <Seg name="drag" options={[['fixed', 'Fixed'], ['zoom', 'Zoom'], ['pan', 'Pan']]} value={drag} onChange={setDrag} />
        <label>Width <input type="range" min={260} max={900} step={10} value={width} onChange={e => setWidth(Number(e.target.value))} /> {width}px</label>
      </div>
      <div className="pair">
        {(only ? [only] : ['plotly', 'svg'] as const).map(b => <Panel key={b} backend={b} view={view} />)}
      </div>
    </PlotlyProvider>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
