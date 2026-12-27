import './page-theme'
import React, { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Plot, PlotlyProvider } from 'pltly/react'
import { SvgBackend } from 'pltly/react/svg'
import type { LegendItemRenderer } from 'pltly/svg'
import { chipItem } from './legend-chips'
import { x, lineData, shadowData, recolorData, multiData, barData, baseLayout } from './fixtures'

const loadPlotly = () => import('plotly.js/dist/plotly-basic.min.js') as any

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
/** Wide enough for two legend items in a row, not three. */
const WRAP_WIDTH = 190

function DragReorderPlot({ id, svg = false, legend, width, legendItem }: { id: string, svg?: boolean, legend?: object, width?: number, legendItem?: LegendItemRenderer }) {
  const [order, setOrder] = useState(lineData.map(t => t.name as string))
  const plot = (
    <Plot
      backend={svg ? SvgBackend : 'plotly'}
      data={order.map(name => lineData.find(t => t.name === name))}
      layout={legend ? { ...baseLayout, legend: { ...baseLayout.legend, ...legend } } : baseLayout}
      onTraceReorder={next => {
        const w = window as any
        w.reorders = { ...w.reorders, [id]: [...(w.reorders?.[id] ?? []), next] }
        setOrder(next)
      }}
      // (an `SvgBackend` prop, which `<Plot>` passes on)
      {...legendItem && { legendItem } as object}
    />
  )
  return width ? <div style={{ width, maxWidth: '100%' }}>{plot}</div> : plot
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
        <DragReorderPlot id="drag-reorder" />
      </PlotCard>

      <PlotCard
        id="drag-reorder-svg"
        title="Drag-reorderable legend, SVG backend"
        desc="The same, on backend={SvgBackend}."
      >
        <DragReorderPlot id="drag-reorder-svg" svg />
      </PlotCard>

      <PlotCard
        id="drag-reorder-custom-svg"
        title="Drag-reorderable custom legend items, SVG backend"
        desc="legendItem: chips drawn by the app (demo/src/legend-chips.tsx); pltly keeps hover, pin and drag."
      >
        <DragReorderPlot id="drag-reorder-custom-svg" svg legendItem={chipItem} />
      </PlotCard>

      {([['', 'plotly'], ['-svg', 'SVG']] as const).map(([suffix, name]) => (
        <PlotCard
          key={`v${suffix}`}
          id={`drag-reorder-v${suffix}`}
          title={`Drag-reorderable vertical legend, ${name} backend`}
          desc="On touch, a swipe from an item scrolls the page; a long-press first drags it."
        >
          <DragReorderPlot id={`drag-reorder-v${suffix}`} svg={suffix === '-svg'} legend={{ orientation: 'v', y: 1 }} />
        </PlotCard>
      ))}

      {([['', 'plotly'], ['-svg', 'SVG']] as const).map(([suffix, name]) => (
        <PlotCard
          key={`wrap${suffix}`}
          id={`drag-reorder-wrap${suffix}`}
          title={`Drag-reorderable legend in two rows, ${name} backend`}
          desc="Too narrow for one row, so C wraps: a drop lands in reading order (row, then x)."
        >
          <DragReorderPlot id={`drag-reorder-wrap${suffix}`} svg={suffix === '-svg'} width={WRAP_WIDTH} />
        </PlotCard>
      ))}
    </PlotlyProvider>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
