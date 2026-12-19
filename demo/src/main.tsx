import React, { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Plot, PlotlyProvider } from 'pltly/react'

const loadPlotly = () => import('plotly.js/dist/plotly-basic.min.js') as any

const x = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
const lineData: any[] = [
  { type: 'scatter', mode: 'lines', name: 'A', x, y: x.map(v => v), line: { width: 2, color: '#1f77b4' } },
  { type: 'scatter', mode: 'lines', name: 'B', x, y: x.map(v => v * 1.5), line: { width: 2, color: '#ff7f0e' } },
  { type: 'scatter', mode: 'lines', name: 'C', x, y: x.map(v => v * 0.5 + 2), line: { width: 2, color: '#2ca02c' } },
]

// Shadow-trace fixture: a single visible legend entry per group. Group 'B' has
// one visible member (B) plus a chain of `showlegend:false` segments (B-old1,
// B-old2). Hovering C should fade ALL B segments (including the shadows) — the
// bug regressed here is that pltly skipped `showlegend:false` traces
// unconditionally, so older segments stayed solid. Single-visible-member group
// → color is irrelevant to matching; here the shadows happen to share B's
// color (the tomat WallclockPlot shape, where restart segments share the
// metric's color), but `shadow-recolor` below covers the different-color case.
const shadowData: any[] = [
  { type: 'scatter', mode: 'lines', name: 'B-old1', x, y: x.map(v => v * 1.5 - 2), line: { width: 2, color: '#ff7f0e' }, legendgroup: 'B', showlegend: false },
  { type: 'scatter', mode: 'lines', name: 'B-old2', x, y: x.map(v => v * 1.5 - 1), line: { width: 2, color: '#ff7f0e' }, legendgroup: 'B', showlegend: false },
  { type: 'scatter', mode: 'lines', name: 'B', x, y: x.map(v => v * 1.5), line: { width: 2, color: '#ff7f0e' }, legendgroup: 'B', showlegend: true },
  { type: 'scatter', mode: 'lines', name: 'C', x, y: x.map(v => v * 0.5 + 2), line: { width: 2, color: '#2ca02c' }, legendgroup: 'C', showlegend: true },
]

// crashes case: shadow deliberately a DIFFERENT color from its visible sibling
// (crashes' 12mo overlay uses `lightenColor`, its "future" segment uses
// `fadeColor`). Group 'P' has ONE visible member (P, blue) + one shadow
// (P-future, a lighter blue — distinct hex), so color must be IGNORED for the
// shadow to follow P. The old `(legendgroup, line.color)` tuple key failed
// here: P-future's color ≠ P's → it stayed solid when P was faded. Hover Q:
// both P and P-future must fade.
const recolorData: any[] = [
  { type: 'scatter', mode: 'lines', name: 'P', x, y: x.map(v => v * 1.2), line: { width: 2, color: '#1f77b4' }, legendgroup: 'P', showlegend: true },
  { type: 'scatter', mode: 'lines', name: 'P-future', x, y: x.map(v => v * 1.2 + 3), line: { width: 2, color: '#9ecae1' }, legendgroup: 'P', showlegend: false },
  { type: 'scatter', mode: 'lines', name: 'Q', x, y: x.map(v => v * 0.6 + 1), line: { width: 2, color: '#2ca02c' }, legendgroup: 'Q', showlegend: true },
]

// tomat multi-metric case: ONE group ('losses') with TWO visible members (TL
// red, VL orange), each with a same-color `showlegend:false` shadow. This is
// the case that *requires* color in the rule: hovering TL must fade VL and
// VL-old (orange) but keep TL and TL-old (red) solid. A legendgroup-only rule
// would (wrongly) treat both shadows identically.
const multiData: any[] = [
  { type: 'scatter', mode: 'lines', name: 'TL', x, y: x.map(v => v * 1.5), line: { width: 2, color: '#d62728' }, legendgroup: 'losses', showlegend: true },
  { type: 'scatter', mode: 'lines', name: 'VL', x, y: x.map(v => v * 1.5 + 4), line: { width: 2, color: '#ff7f0e' }, legendgroup: 'losses', showlegend: true },
  { type: 'scatter', mode: 'lines', name: 'TL-old', x, y: x.map(v => v * 1.5 - 3), line: { width: 2, color: '#d62728' }, legendgroup: 'losses', showlegend: false },
  { type: 'scatter', mode: 'lines', name: 'VL-old', x, y: x.map(v => v * 1.5 + 1), line: { width: 2, color: '#ff7f0e' }, legendgroup: 'losses', showlegend: false },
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

// `onTraceReorder` fixture: dragging a legend item reorders the traces (and so
// the legend); reported orders are logged for `e2e/legend-drag-click.spec.ts`.
function DragReorderPlot() {
  const [order, setOrder] = useState(lineData.map(t => t.name as string))
  return (
    <Plot
      data={order.map(name => lineData.find(t => t.name === name))}
      layout={baseLayout}
      onTraceReorder={next => {
        const w = window as any
        w.reorders = [...(w.reorders ?? []), next]
        setOrder(next)
      }}
    />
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
        id="shadow-fade"
        title="Shadow trace fade (showlegend:false segments follow visible sibling)"
        desc="Hover C: all B segments fade together (including the two showlegend:false shadows that share B's legendgroup + color)."
      >
        <Plot
          data={shadowData}
          layout={baseLayout}
        />
      </PlotCard>

      <PlotCard
        id="shadow-recolor"
        title="Shadow trace fade · different-color shadow (crashes case)"
        desc="Group P has one visible member (P, blue) + a lighter-blue showlegend:false shadow. Hover Q: P AND its differently-colored shadow fade together (color is ignored for single-visible-member groups)."
      >
        <Plot data={recolorData} layout={baseLayout} />
      </PlotCard>

      <PlotCard
        id="shadow-multi"
        title="Shadow trace fade · color disambiguation (tomat losses group)"
        desc="One legendgroup, two visible metrics (TL red, VL orange), each with a same-color shadow. Hover TL: VL + VL-old (orange) fade; TL + TL-old (red) stay solid."
      >
        <Plot data={multiData} layout={baseLayout} />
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
        id="bar-active-wide"
        title="Bar plot active width beyond the autorange"
        desc="Active trace `width: 1.6` would widen the x autorange if restyled unpinned; hover must leave the axes where they were. See e2e/fade-restyle-side-effects.spec.ts."
      >
        <Plot
          data={barData}
          layout={baseLayout}
          activeStyle={() => ({ width: 1.6 })}
        />
      </PlotCard>

      <PlotCard
        id="fade-linked"
        title="soloMode: 'fade' + linkedTraces (paint-atomicity fixture)"
        desc="Hovering an LI fades the others AND moves the dashed avg line to the active trace's mean, in one paint — no frame where the fade is undone by the linked-trace update. See e2e/fade-linked-atomic.spec.ts."
      >
        <Plot
          data={lineData}
          layout={baseLayout}
          linkedTraces={(active, all) => {
            if (!all.length) return []
            const src = (active ?? all[0]) as any
            const ys = src.y as number[]
            const avg = ys.reduce((a, b) => a + b, 0) / ys.length
            return [{
              type: 'scatter', mode: 'lines',
              name: active ? `${src.name} avg` : 'avg',
              x, y: x.map(() => avg),
              showlegend: false,
              hoverinfo: 'skip',
              line: { color: 'rgba(0,0,0,0.6)', width: 2, dash: 'dash' },
            } as any]
          }}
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

      <PlotCard
        id="drag-reorder"
        title="Drag-reorderable legend (onTraceReorder)"
        desc="Drag a legend item to reorder the traces; a plain click still pins it. See e2e/legend-drag-click.spec.ts."
      >
        <DragReorderPlot />
      </PlotCard>
    </PlotlyProvider>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
