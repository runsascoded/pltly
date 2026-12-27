// Plot notes (`specs/plot-notes.md`) on both backends: crashes' (years, a glyph per severity, text below while hovered
// or pinned), path's (months, numbered markers, clipped to the x range, a summary line) and ctbk's (exact days on
// monthly bars, and a line in the unified hover box). URL params: `case` (only that one), `backend` (only that one).
// `window.noteStates[<case>:<backend>]`: the open notes, for `e2e/notes.spec.ts`.
import './page-theme'
import { createRoot } from 'react-dom/client'
import { Plot, PlotNotes, PlotlyProvider, useNotes, useTheme, type PlotNotesProps } from 'pltly/react'
import type { PlotNote } from 'pltly/core'
import { noteHoverTrace, withNotes, type NoteLayersOpts } from 'pltly/plotly'

import { BACKENDS, type Backend } from './backends'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const loadPlotly = () => import('plotly-under-test' as string).then((m: any) => m.default ?? m)

declare global {
  interface Window {
    noteStates: Record<string, { previewed: readonly string[], pinned: readonly string[] }>
  }
}
window.noteStates = {}

const iso = (y: number, m: number) => `${y}-${String(m).padStart(2, '0')}-01`
const months = (y0: number, n: number) => Array.from({ length: n }, (_, i) => iso(y0 + Math.floor(i / 12), i % 12 + 1))
const wave = (i: number) => Math.round(60 + 25 * Math.sin(i / 3) + (i * 37) % 11)

interface Case {
  id: string
  title: string
  note: string
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any[]
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  layout: any
  notes: PlotNote[]
  layers: NoteLayersOpts<PlotNote>
  list: Omit<PlotNotesProps<PlotNote>, 'state'>
}

const layout = { height: 240, margin: { l: 40, r: 16, t: 16, b: 28 }, showlegend: false }

const years = Array.from({ length: 20 }, (_, i) => 2005 + i)
const yearNotes: PlotNote[] = [
  {
    id: 'gap',
    title: 'NJDOT crashes under-reported',
    severity: 'warning',
    x0: 2013,
    x1: 2018,
    body: "The parkway's police stopped filing crash reports with NJDOT.\n\nNJSP's fatal-crash data isn't affected.",
    refs: [{ url: 'https://example.com/gap', label: 'NJDOT crash data' }],
  },
  { id: 'covid', title: 'COVID-era reporting', severity: 'caveat', x0: 2020, x1: 2020, body: 'Some agencies reported late.', marker: { xanchor: 'left', xshift: 2 } },
  { id: 'method', title: 'Method change', x: 2022, body: 'Counts include private property from here.' },
]

const pathMonths = months(2012, 120)
const pathNotes: PlotNote[] = [
  { id: 'sandy', title: 'Hurricane Sandy', severity: 'caveat', x0: '2012-11', x1: '2013-02', body: 'Flooded tunnels and stations.' },
  { id: 'wtc-exp', title: 'WTC, Exchange Place closed most weekends', severity: 'caveat', x0: '2014-02', x1: '2014-12', body: 'Sandy repairs, and Positive Train Control.' },
  { id: 'wtc', title: 'WTC closed most weekends', severity: 'caveat', x0: '2019-01', x1: '2020-12', body: 'Sandy tunnel repairs.' },
]
const pathNumber = (n: PlotNote) => pathNotes.indexOf(n) + 1

const ctbkMonths = months(2023, 24)
const ctbkNotes: PlotNote[] = [
  { id: 'inactive', title: 'Station inactive', x0: '2023-09-16', x1: '2023-10-31', body: "Citi Bike's own trip data has no rides starting or ending here." },
]

const CASES: Case[] = [
  {
    id: 'years',
    title: "Years (crashes'): a glyph per severity",
    note: 'hover a glyph, or a bar in a noted year: its note opens below; click a glyph to pin it. A point note (2022) is a dotted line',
    data: [{ type: 'bar', name: 'Crashes', x: years, y: years.map((_, i) => wave(i)) }],
    layout: { ...layout, xaxis: { dtick: 2 } },
    notes: yearNotes,
    layers: { period: 'year' },
    list: { summary: false },
  },
  {
    id: 'months',
    title: "Months (path's): numbered, clipped to the x range",
    note: "Sandy's band starts at the axis's left edge (Jan '13); the summary line opens them all",
    data: [{ type: 'scatter', mode: 'lines', name: 'Rides', x: pathMonths, y: pathMonths.map((_, i) => wave(i)) }],
    layout: { ...layout, xaxis: { type: 'date', range: ['2013-01-01', '2021-12-01'] } },
    notes: pathNotes,
    layers: { period: 'month', marker: 'number', number: pathNumber },
    list: { number: pathNumber, summary: 'Notes on service disruptions' },
  },
  {
    id: 'days',
    title: "Days on monthly bars (ctbk's), and the unified hover box",
    note: 'Sep 16 – Oct 31: the band starts halfway through September\'s slot. Hover October (no bar): the hover box says why',
    data: [
      { type: 'bar', name: 'Rides', x: ctbkMonths, y: ctbkMonths.map((m, i) => m === '2023-10-01' ? null : m === '2023-09-01' ? wave(i) / 2 : wave(i)) },
      noteHoverTrace(ctbkNotes, ctbkMonths),
    ],
    layout: { ...layout, hovermode: 'x unified', bargap: 0, xaxis: { type: 'date' } },
    notes: ctbkNotes,
    layers: { period: 'month' },
    list: {},
  },
]

function Panel({ c, backend }: { c: Case, backend: Backend }) {
  const state = useNotes(c.notes)
  const { isDark } = useTheme()
  window.noteStates[`${c.id}:${backend}`] = { previewed: state.previewed, pinned: state.pinned }
  return (
    <div className="panel" data-case={c.id} data-backend={backend} style={{ width: 600, maxWidth: '100%' }}>
      <div className="tag">{backend === 'plotly' ? 'plotly backend' : 'backend={SvgBackend}'}</div>
      <Plot data={c.data} layout={withNotes(c.layout, c.notes, { ...c.layers, dark: isDark })} backend={BACKENDS[backend]} {...state.handlers} />
      <PlotNotes state={state} {...c.list} />
    </div>
  )
}

function App() {
  const params = new URLSearchParams(location.search)
  const only = params.get('case')
  const onlyBackend = params.get('backend') as Backend | null
  const backends: Backend[] = onlyBackend ? [onlyBackend] : ['plotly', 'svg']
  return (
    <PlotlyProvider loader={loadPlotly}>
      <h1>pltly: plot notes</h1>
      <p className="intro">
        <code>noteLayers</code> / <code>withNotes</code> (<code>pltly/plotly</code>) draw each note's band (or line) and
        marker; <code>useNotes</code> and <code>&lt;PlotNotes&gt;</code> (<code>pltly/react</code>) open its text below
        the plot while hovered, or pinned (click).
      </p>
      {CASES.filter(c => !only || c.id === only).map(c => (
        <div className="case" key={c.id}>
          <h2>{c.title} <code style={{ fontWeight: 400, color: '#999' }}>{c.id}</code></h2>
          <p>{c.note}</p>
          <div className="pair">{backends.map(b => <Panel key={b} c={c} backend={b} />)}</div>
        </div>
      ))}
    </PlotlyProvider>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
