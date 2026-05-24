import React from 'react'
import { createRoot } from 'react-dom/client'
import { Plot, PlotlyProvider } from 'pltly/react'

const loadPlotly = () => import('plotly.js/dist/plotly-basic.min.js') as any

const x = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
const lineData: any[] = [
  { type: 'scatter', mode: 'lines', name: 'A', x, y: x.map(v => v), line: { width: 2, color: '#1f77b4' } },
  { type: 'scatter', mode: 'lines', name: 'B', x, y: x.map(v => v * 1.5), line: { width: 2, color: '#ff7f0e' } },
  { type: 'scatter', mode: 'lines', name: 'C', x, y: x.map(v => v * 0.5 + 2), line: { width: 2, color: '#2ca02c' } },
]
const barData: any[] = [
  { type: 'bar', name: 'A', x, y: x.map(v => v + 1), marker: { color: '#1f77b4' } },
  { type: 'bar', name: 'B', x, y: x.map(v => v * 1.2), marker: { color: '#ff7f0e' } },
  { type: 'bar', name: 'C', x, y: x.map(v => v * 0.8 + 1), marker: { color: '#2ca02c' } },
]

const baseLayout: any = {
  height: 220,
  margin: { l: 36, r: 16, t: 8, b: 28 },
  showlegend: true,
  legend: { orientation: 'h', y: -0.2 },
}

function PlotCard({ id, title, desc, children }: { id: string; title: string; desc: string; children: React.ReactNode }) {
  return (
    <section data-plot={id}>
      <h2>{title}</h2>
      <p>{desc}</p>
      <div className="plot">{children}</div>
    </section>
  )
}

function App() {
  return (
    <PlotlyProvider loader={loadPlotly}>
      <h1>pltly · activeStyle / inactiveStyle</h1>

      <PlotCard
        id="default-fade"
        title="Default opacity fade (no styles)"
        desc="Hover a legend item; non-active traces fade to the default opacity."
      >
        <Plot data={lineData} layout={baseLayout} />
      </PlotCard>

      <PlotCard
        id="line-emphasis"
        title="Line emphasis (activeStyle.line.width)"
        desc="Active trace bumps to width 5; others greyed and thinned to width 1."
      >
        <Plot
          data={lineData}
          layout={baseLayout}
          activeStyle={() => ({ line: { width: 5 } })}
          inactiveStyle={() => ({ line: { color: '#bbb', width: 1 } })}
        />
      </PlotCard>

      <PlotCard
        id="bar-fade"
        title="Bar plot opacity fade (regression check)"
        desc="Inactive bars must actually paint at opacity 0.3 — not just have the data slot updated."
      >
        <Plot
          data={barData}
          layout={baseLayout}
          inactiveStyle={() => ({ opacity: 0.3 })}
        />
      </PlotCard>

      <PlotCard
        id="bar-active-width"
        title="Bar plot active-trace width override"
        desc="Active group thickens to width 0.25; others keep base width and fade to 0.3."
      >
        <Plot
          data={barData}
          layout={baseLayout}
          activeStyle={() => ({ width: 0.25 })}
          inactiveStyle={() => ({ opacity: 0.3 })}
        />
      </PlotCard>

      <PlotCard
        id="hide-mode-bars-linked"
        title="soloMode: 'hide' stacked bars + linkedTraces (render-count fixture)"
        desc="Hovering an LI must issue exactly ONE visible-changing Plotly.update call from applyFadeSolo — even with linkedTraces present (which previously fired a redundant afterplot reapply). See e2e/hide-mode-render-count.spec.ts."
      >
        <Plot
          data={barData}
          layout={{ ...baseLayout, barmode: 'stack' as const, yaxis: { autorange: false, range: [0, 50] } }}
          soloMode="hide"
          // Always returns ≥1 linked trace (avg line follows the active LI or
          // falls back to a stack-sum avg). Mirrors the `path/BridgeTunnel`
          // shape that triggered the `linkedTraces` afterplot reapply path:
          // when `linkedTracesFn(null, data).length > 0` pltly's
          // `linkedCountRef` is non-zero so its activeTrace `useEffect`
          // doesn't early-bail and fires `Plotly.update`, which in turn
          // re-triggers `applyFadeSolo` via `afterRender`.
          linkedTraces={(active, all) => {
            if (!all.length) return []
            const xs = (all[0] as any).x as number[]
            const sumY = active
              ? ((active as any).y as number[])
              : xs.map((_, i) => {
                  let s = 0
                  for (const t of all) s += ((t as any).y as number[])[i] ?? 0
                  return s
                })
            const avg = sumY.reduce((a, b) => a + b, 0) / sumY.length
            return [{
              type: 'scatter', mode: 'lines',
              name: active ? `${(active as any).name} avg` : 'all avg',
              x: xs, y: xs.map(() => avg),
              showlegend: false,
              line: { color: 'rgba(0,0,0,0.6)', width: 2, dash: 'dash' },
            } as any]
          }}
        />
      </PlotCard>
    </PlotlyProvider>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
