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
    </PlotlyProvider>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
