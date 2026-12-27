// `useCustomHover` on both backends: the same data and hook, rendered by the plotly backend and by
// `<Plot backend={SvgBackend}>`, wired either through `<Plot customHover>` (hbt) or by hand through
// `onHover` / `onUnhover` (crashes' `YtdDeathsPlot`). `?fixture=<id>&backend=<plotly|svg>&wiring=<prop|events>`
// renders one plot (what `e2e/custom-hover.spec.ts` drives); otherwise all of them, for hovering by
// hand. `window.customHover[<id>:<backend>:<wiring>]` is the hook's latest state.
import './page-theme'
import { useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { Plot, PlotlyProvider, useCustomHover } from 'pltly/react'
import { CUSTOM_HOVER_FIXTURES, type CustomHoverFixture } from './custom-hover-configs'

import { BACKENDS, type Backend } from './backends'
type Wiring = 'prop' | 'events'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const loadPlotly = () => import('plotly-under-test' as string).then((m: any) => {
  const P = m.default ?? m
  window.plotlyVersion = P.version
  return P
})

export interface CustomHoverC {
  isActive: boolean
  x: string | number | null
  /** `key: y` per group, in order */
  groups: string[]
  position: { x: number, y: number } | null
}

declare global {
  interface Window {
    customHover: Record<string, CustomHoverC>
    plotlyVersion?: string
  }
}
window.customHover = {}

function Panel({ fx, backend, wiring }: { fx: CustomHoverFixture, backend: Backend, wiring: Wiring }) {
  const key = `${fx.id}:${backend}:${wiring}`
  const hover = useCustomHover({ data: fx.data })
  const { isActive, x, groups, position } = hover
  useEffect(() => {
    window.customHover[key] = { isActive, x, position, groups: groups.map(g => `${g.key}: ${g.point.y}`) }
  })
  return (
    <div className="panel">
      <div className="tag">{backend} · {wiring}</div>
      <div data-plot={fx.id} data-backend={backend} style={{ width: 600, maxWidth: '100%', position: 'relative' }}>
        {wiring === 'prop'
          ? <Plot data={fx.data} layout={fx.layout} backend={BACKENDS[backend]} customHover={hover} />
          : <Plot
              data={fx.data.map(t => ({ ...t, hoverinfo: 'none' }) as typeof t)}
              layout={{ ...fx.layout, hovermode: 'x' }}
              backend={BACKENDS[backend]}
              onHover={hover.handleHover}
              onUnhover={hover.handleUnhover}
            />}
        {isActive && position && (
          <div className="tooltip" style={{ position: 'absolute', left: position.x + 8, top: position.y, background: '#222', color: '#eee', padding: '4px 8px', fontSize: 12, pointerEvents: 'none' }}>
            <b>{String(x)}</b>
            {groups.map(g => <div key={g.key}>{g.key}: {g.point.y}</div>)}
          </div>
        )}
      </div>
    </div>
  )
}

const params = new URLSearchParams(location.search)
const pick = <T extends string>(name: string, all: T[]): T[] => {
  const v = params.get(name) as T | null
  return v ? [v] : all
}

createRoot(document.getElementById('root')!).render(
  <PlotlyProvider loader={loadPlotly}>
    <h1>pltly: <code>useCustomHover</code> on both backends</h1>
    {pick('fixture', CUSTOM_HOVER_FIXTURES.map(f => f.id)).map(id => {
      const fx = CUSTOM_HOVER_FIXTURES.find(f => f.id === id)!
      return (
        <div className="case" key={id}>
          <h2>{fx.title}</h2>
          {pick<Wiring>('wiring', ['prop', 'events']).map(w => (
            <div className="pair" key={w}>
              {pick<Backend>('backend', ['plotly', 'svg']).map(b => <Panel key={b} fx={fx} backend={b} wiring={w} />)}
            </div>
          ))}
        </div>
      )
    })}
  </PlotlyProvider>,
)
