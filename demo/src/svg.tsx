// Side-by-side review page (plotly | `<SvgPlot>`) for every scene-parity config, plus the hooks
// `e2e/svg-scene-parity.spec.ts` drives: `window.svgReady`, `window.svgCompare(name)`. `?q=<text>`
// shows only the configs whose names contain it (case-insensitive; lighter on phones).
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { SvgPlot, layoutScene, marksInOrder } from 'pltly/svg'
import { SVG_MODULES } from './backends'
import { CONFIGS, type SvgConfig } from './svg-configs'
import { fromPlotly, fromScene, type Comparable } from './svg-compare'

declare global {
  interface Window {
    svgReady: Promise<void>
    svgCompare: (name: string) => Promise<{ ours: Comparable, plotly: Comparable }>
    svgDomCounts: (name: string) => { ours: Record<string, number | number[] | number[][]>, scene: Record<string, number | number[] | number[][]> }
    plotlyVersion?: string
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let Plotly: any
const plotlyLoaded = import('plotly-under-test' as string).then(m => {
  Plotly = m.default ?? m
  window.plotlyVersion = Plotly.version
})

// DOM ids by config index (names can collide after slugging)
const slug = (name: string) => String(CONFIGS.findIndex(c => c.name === name))
const query = new URLSearchParams(location.search).get('q')?.toLowerCase()
const SHOWN = query ? CONFIGS.filter(c => c.name.toLowerCase().includes(query)) : CONFIGS
const rendered = new Map<string, Promise<void>>()
const resolvers = new Map<string, () => void>()
for (const c of SHOWN) rendered.set(c.name, new Promise(res => resolvers.set(c.name, res)))
window.svgReady = Promise.all(rendered.values()).then(() => undefined)

function PlotlyPanel({ cfg }: { cfg: SvgConfig }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current!
    let cancelled = false
    plotlyLoaded
      .then(() => Plotly.newPlot(el, structuredClone(cfg.data), structuredClone(cfg.layout), { displayModeBar: false, staticPlot: false }))
      .then(() => { if (!cancelled) resolvers.get(cfg.name)!() })
    return () => { cancelled = true; Plotly?.purge(el) }
  }, [cfg])
  return <div ref={ref} id={`plotly-${slug(cfg.name)}`} />
}

function Case({ cfg }: { cfg: SvgConfig }) {
  let ours: JSX.Element
  try {
    layoutScene(cfg.data, cfg.layout, { width: cfg.layout.width!, height: cfg.layout.height!, modules: SVG_MODULES })
    ours = <div id={`svg-${slug(cfg.name)}`}><SvgPlot data={cfg.data} layout={cfg.layout} modules={SVG_MODULES} /></div>
  } catch (e) {
    ours = <div className="err">{String(e)}</div>
  }
  return (
    <div className="case">
      <h2>{cfg.name}</h2>
      <p>{cfg.note}</p>
      <div className="pair">
        <div className="panel"><div className="tag">plotly</div><PlotlyPanel cfg={cfg} /></div>
        <div className="panel"><div className="tag">pltly/svg</div>{ours}</div>
      </div>
    </div>
  )
}

function App() {
  const [version, setVersion] = useState<string | null>(null)
  useEffect(() => { plotlyLoaded.then(() => setVersion(Plotly.version)) }, [])
  return (
    <>
      <h1>pltly/svg vs plotly</h1>
      <p className="intro">
        Static cartesian renderer + legend , category axes, a second y axis, tick angles, automargin and titles
        (slice 4; household-vehicles' chart is the last three cases). Legend interactions are side by side on{' '}
        <a href="svg-interact.html">svg-interact.html</a>, hover on <a href="svg-hover.html">svg-hover.html</a>. Each case: plotly, then <code>&lt;SvgPlot&gt;</code>,
        for the same <code>{'{ data, layout }'}</code>. Structured parity is asserted by <code>e2e/svg-scene-parity.spec.ts</code>.
      </p>
      <p className="intro">
        Comparing against plotly <strong>{version ?? '…'}</strong>. Consumers run the <code>runsascoded/plotly.js</code> fork
        (3.3.1); stock 2.35.3 differs on a few cases (<code>EXPECTED_DIFFS_STOCK</code>). To review against the fork, start
        the server with <code>PLOTLY_UNDER_TEST=&lt;fork&gt;/lib/index-basic.js</code>.
      </p>
      {query && <p className="intro">Showing {SHOWN.length} of {CONFIGS.length} cases, those matching <code>{query}</code> (<a href="?">all</a>).</p>}
      {SHOWN.map(c => <Case key={c.name} cfg={c} />)}
    </>
  )
}

window.svgCompare = async (name: string) => {
  const cfg = CONFIGS.find(c => c.name === name)
  if (!cfg) throw new Error(`no config ${name}`)
  const gd = document.getElementById(`plotly-${slug(name)}`)
  const scene = layoutScene(cfg.data, cfg.layout, { width: cfg.layout.width!, height: cfg.layout.height!, modules: SVG_MODULES })
  return { ours: fromScene(scene, cfg.data), plotly: await fromPlotly(gd) }
}

window.svgDomCounts = (name: string) => {
  const cfg = CONFIGS.find(c => c.name === name)!
  const root = document.getElementById(`svg-${slug(name)}`)!
  const scene = layoutScene(cfg.data, cfg.layout, { width: cfg.layout.width!, height: cfg.layout.height!, modules: SVG_MODULES })
  const q = (sel: string) => root.querySelectorAll(sel).length
  // (`scattergl` traces are drawn on a canvas)
  const svgScatters = scene.scatters.filter(s => !s.gl)
  const glTraces = scene.scatters.filter(s => s.gl).map(s => s.trace)
  return {
    ours: {
      rects: q('.pltly-bars rect'),
      patterns: Array.from(root.querySelectorAll('.pltly-bars rect')).filter(r => document.getElementById(/^url\(#(.+)\)$/.exec(r.getAttribute('fill')!)?.[1] ?? '')).length,
      barTexts: q('.pltly-bars > text'),
      polylines: q('.pltly-scatter polyline'),
      fills: q('.pltly-scatter > path.pltly-fill'),
      markers: q('.pltly-scatter .pltly-marker'),
      scatterTexts: q('.pltly-scatter > text.pltly-scattertext'),
      labels: q('.pltly-xaxis text, .pltly-yaxis text, .pltly-y2axis text'),
      legendItems: q('.pltly-legend-item'),
      legendSymbols: q('.pltly-legend-symbol > :not(defs)'),
      title: q('.pltly-title'),
      shapes: ['below', 'above'].map(l => q(`.pltly-shapes-${l} > path`)),
      images: ['below-paper', 'below', 'above'].map(l => q(`.pltly-images-${l} > image`)),
      annotations: q('.pltly-annotation'),
      annotationLines: q('.pltly-annotation-line'),
      order: Array.from(root.querySelectorAll('.pltly-marks > [data-trace]'), g => Number(g.getAttribute('data-trace'))),
      heatmaps: Array.from(root.querySelectorAll('.pltly-marks > .pltly-heatmap'), h => Number(h.getAttribute('data-trace'))),
      colorbars: Array.from(root.querySelectorAll('.pltly-colorbar'), c => [
        Number(c.getAttribute('data-trace')),
        c.querySelectorAll('.pltly-cbaxis text').length,
        c.querySelectorAll('.pltly-cbaxis line').length,
        c.querySelectorAll('.pltly-cbtitle').length,
      ]),
      // (one canvas, listing its traces)
      gl: Array.from(root.querySelectorAll('.pltly-gl canvas')).flatMap(c => c.getAttribute('data-traces')!.split(',').map(Number)),
    },
    scene: {
      rects: scene.bars.reduce((n, b) => n + b.rects.length, 0),
      patterns: scene.bars.reduce((n, b) => n + b.rects.filter(r => r.pattern).length, 0),
      barTexts: scene.bars.reduce((n, b) => n + b.texts.length, 0),
      polylines: svgScatters.reduce((n, s) => n + (s.line?.segments.length ?? 0), 0),
      fills: svgScatters.reduce((n, s) => n + s.fills.length, 0),
      markers: svgScatters.reduce((n, s) => n + (s.markers?.points.length ?? 0), 0),
      scatterTexts: svgScatters.reduce((n, s) => n + s.texts.length, 0),
      labels: [scene.xaxis, scene.yaxis, scene.yaxis2].reduce((n, a) => !a ? n : n + a.ticks.filter(t => t.label).length + (a.title ? 1 : 0), 0),
      legendItems: scene.legend?.items.length ?? 0,
      legendSymbols: scene.legend?.items.reduce((n, i) => n + (i.fill ? 1 : 0) + (i.line ? 1 : 0) + (i.marker ? 1 : 0) + (i.bar ? 1 : 0) + (i.sample ? 1 : 0), 0) ?? 0,
      title: scene.title ? 1 : 0,
      shapes: [scene.shapes.below.length, scene.shapes.above.length],
      images: [scene.images.belowPaper.length, scene.images.belowAxes.length, scene.images.above.length],
      annotations: scene.annotations.length,
      annotationLines: scene.annotations.filter(a => a.arrow).length,
      order: marksInOrder(scene).filter(m => !(m.kind === 'scatter' && m.gl)).map(m => m.trace),
      heatmaps: scene.heatmaps.map(h => h.trace),
      colorbars: scene.colorbars.map(c => [c.trace, c.labels.length, c.tickMarks?.segments.length ?? 0, c.title ? 1 : 0]),
      gl: glTraces,
    },
  }
}

createRoot(document.getElementById('root')!).render(<App />)
