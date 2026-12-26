/** Our own pies (`pltly/pie`), live: the gallery's charts (`src/gallery/pie.tsx`), to pick wedges in. `?q=` keeps
 *  those whose name has it; `?theme=dark`. */
import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { PIE_FONT } from 'pltly/pie'
import { PIE_GALLERY } from '../../src/gallery/pie'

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
        click or tap to pin it, and click or tap anywhere else to unpin. The same charts, drawn in Node, are
        in <code>src/gallery/svg/</code>.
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
    </>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
