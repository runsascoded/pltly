// pltly's SVG entries, code and types, with no plotly.js installed. `skipLibCheck: false`, so pltly's own
// `.d.ts` files are checked too: a stray `import type … from 'plotly.js'` there fails `tsc`.
import { createRoot } from 'react-dom/client'
import { SvgBackend, useTheme } from 'pltly/react/svg'
import { layoutScene, type Layout, type Trace } from 'pltly/svg'
import { sceneToSvg } from 'pltly/svg/static'

const data: Trace[] = [
  { type: 'scatter', x: [1, 2, 3], y: [2, 1, 3], name: 'a' },
  { type: 'bar', x: [1, 2, 3], y: [1, 3, 2], name: 'b' },
]
// @ts-expect-error The SVG backend draws no pies: `data` is typed, not `any`.
const pie: Trace = { type: 'pie', values: [1, 2] }

export function cardSvg(layout: Layout): string {
  return sceneToSvg(layoutScene(data, layout, { width: 400, height: 200, measureText: (text, font) => ({ width: text.length * font.size * 0.6, height: font.size }) }))
}

function App() {
  const { theme } = useTheme()
  return (
    <>
      <SvgBackend data={data} layout={{ height: 200, font: { color: theme.font } }} onTraceReorder={order => console.log(order)} />
      {/* @ts-expect-error `brush` is plotly-only, so not a prop. */}
      <SvgBackend data={data} brush />
    </>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
console.log(pie)
