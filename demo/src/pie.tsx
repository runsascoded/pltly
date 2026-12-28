/** Our own pies (`pltly/pie`), live: the gallery's charts (`src/gallery/pie.tsx`), to pick wedges in, and one sized
 *  by its container. `?q=` keeps those whose name has it; `?theme=dark`. */
import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { PIE_FONT, PieChart } from 'pltly/pie'
import { EXPENSES, PIE_GALLERY } from '../../src/gallery/pie'

/** A `PieChart` with no `width`, as wide as its container (whose width the slider sets): `?q=auto-width`. */
function AutoWidth() {
  const [width, setWidth] = useState(480)
  return (
    <div className="case" data-name="auto-width">
      <h2>As wide as its container <code style={{ fontWeight: 400, color: '#999' }}>auto-width</code></h2>
      <p>No <code>width</code>: the pie measures its container, and redraws when that changes.</p>
      <label>Container <input type="range" min={240} max={720} step={10} value={width} onChange={e => setWidth(Number(e.target.value))} /> {width}px</label>
      <div className="panel" data-container style={{ width }}><PieChart slices={EXPENSES} height={300} legend="auto" /></div>
    </div>
  )
}

function App() {
  const params = new URLSearchParams(location.search)
  const q = params.get('q')
  const [dark, setDark] = useState(params.get('theme') === 'dark')
  useEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light' }, [dark])
  return (
    <>
      <h1>pltly: pies</h1>
      <p className="intro">
        <code>pltly/pie</code>: our own pies and donuts, not plotly's. Hover or focus a wedge or a legend row to pick it,
        click or tap to pin it, and click or tap anywhere else to unpin; arrow keys step through them. The same charts,
        drawn in Node, are in <code>src/gallery/svg/</code>.
      </p>
      <div className="controls">
        <label><input type="checkbox" checked={dark} onChange={e => setDark(e.target.checked)} /> Dark</label>
      </div>
      {PIE_GALLERY.filter(item => !q || item.name.includes(q)).map(item => (
        <div className="case" key={item.name} data-name={item.name}>
          <h2>{item.title} <code style={{ fontWeight: 400, color: '#999' }}>{item.name}</code></h2>
          <p>{item.desc}</p>
          <div className="panel">{item.render({ font: PIE_FONT })}</div>
        </div>
      ))}
      {(!q || 'auto-width'.includes(q)) && <AutoWidth />}
    </>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
