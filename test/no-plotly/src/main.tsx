// pltly's entries other than `pltly` and `pltly/react` (which hold the plotly `<Plot>`), code and types, with no
// plotly.js installed. `skipLibCheck: false`, so pltly's own `.d.ts` files are checked too: a stray
// `import type … from 'plotly.js'` there fails `tsc`.
import { useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { autoMobileConfig } from 'pltly/mobile'
import { legendBelow, noteHoverTrace, repelLabels, seriesTraces, themedLayout, withNotes, yearTicks } from 'pltly/plotly'
import { HoverBox, PlotNotes, SeriesIcon, SvgBackend, useCustomHover, useNotes, usePlotAreaWidth, useTheme, useTraceHighlight } from 'pltly/react/svg'
import { areaScale, PieChart } from 'pltly/pie'
import { layoutScene, type Layout, type Trace } from 'pltly/svg'
import { sceneToSvg } from 'pltly/svg/static'
import { heatmap } from 'pltly/svg/modules'

const data: Trace[] = [
  { type: 'scatter', x: [1, 2, 3], y: [2, 1, 3], name: 'a' },
  { type: 'bar', x: [1, 2, 3], y: [1, 3, 2], name: 'b' },
]
// @ts-expect-error The SVG backend draws no pies: `data` is typed, not `any`.
const pie: Trace = { type: 'pie', values: [1, 2] }

export function cardSvg(layout: Layout): string {
  return sceneToSvg(layoutScene(data, layout, { width: 400, height: 200, measureText: (text, font) => ({ width: text.length * font.size * 0.6, height: font.size }) }))
}

const years = [2020, 2021, 2022]
const series = seriesTraces(years, [{ name: 'a', color: '#f00', values: [1, 2, 3] }], { mode: 'stack', value: 'n', labels: 'out', plotWidth: 300, plotHeight: 200 })
// @ts-expect-error `seriesTraces`' traces are typed, not `any`.
const notTraces: number = series.traces
const labels = repelLabels([{ x: 2021, y: 2, markerSize: 6, text: 'a' }], { plotWidth: 300, plotHeight: 200, xRange: [2020, 2022], yRange: [0, 3], margin: { t: 10, r: 10, b: 30, l: 40 } })
// @ts-expect-error `repelLabels`' annotations are typed, not `any`.
const notAnnotations: string = labels.annotations
const notes = [{ id: 'gap', title: 'Data gap', severity: 'warning' as const, x0: 2020, x1: 2021 }]
const noteTrace = noteHoverTrace(notes, years)

function App() {
  const { theme } = useTheme()
  const ref = useRef<HTMLDivElement>(null)
  const plotWidth = usePlotAreaWidth(ref, 300)
  const highlight = useTraceHighlight(['a'])
  const hover = useCustomHover({ data })
  const { legend, marginB } = legendBelow({ names: ['a'], plotWidth, plotHeight: 200 })
  const noteState = useNotes(notes)
  return (
    <div ref={ref}>
      <SvgBackend data={data} layout={{ height: 200, font: { color: theme.font } }} onTraceReorder={order => console.log(order)} />
      <SvgBackend data={noteTrace ? [...data, noteTrace] : data} layout={withNotes({ height: 200 }, notes, { period: 'year' })} {...noteState.handlers} />
      <PlotNotes state={noteState} />
      <SvgBackend
        data={highlight.fadeTraces(series.traces)}
        layout={{
          ...themedLayout(theme),
          barmode: series.barmode,
          xaxis: { tickmode: 'array', ...yearTicks(2020, 2022, plotWidth) },
          yaxis: series.yaxis,
          annotations: [...series.annotations ?? [], ...labels.annotations],
          legend,
          margin: { b: marginB },
        }}
        config={autoMobileConfig(true)}
        customHover={hover}
      />
      <HoverBox state={hover}>{groups => groups.map(g => <span key={g.key}>{g.point.trace.name}</span>)}</HoverBox>
      <SeriesIcon mode="stack" />
      <SvgBackend data={[{ type: 'heatmap', z: [[1, 2], [3, 4]] }]} layout={{ height: 200 }} modules={[heatmap]} />
      <PieChart slices={[{ label: 'a', value: 2 }, { label: 'b', value: 1 }]} width={300} height={200} hole={0.5} legend="auto" scale={areaScale(3, 4)} />
      {/* @ts-expect-error `brush` is plotly-only, so not a prop. */}
      <SvgBackend data={data} brush />
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
console.log(pie, notTraces, notAnnotations)
