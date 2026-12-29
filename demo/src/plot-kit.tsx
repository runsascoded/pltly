// The plot kit on both backends: `seriesTraces`, `legendBelow`, `yearTicks` / `hourTicks` sized by
// `usePlotAreaWidth`, the URL codecs and icons behind its controls, and `useDataTable`'s buttons on each panel's top
// row. URL params: `x` (`years` |
// `hours`), `m` / `v` / `t` / `lg` (the kit's codecs), `w` (panel px), `backend` (only that one), `late` (ms
// to show "Loading…" before mounting the plot, as apps that load data first do).
import './page-theme'
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { Layout } from 'plotly.js'
import {
  FADE_OPACITY, labelModes, labelOptions, labelParam, legendModeParam, modeParam, resolveLabels, resolveMode, valueParam,
  type LabelMode, type LabelOff, type LabelOption, type LegendMode, type PlotMode, type UrlCodec, type ValueMode,
} from 'pltly/core'
import { HOUR_LABELS, hourTicks, legendBelow, seriesTraces, yearTicks, type PlotSeries } from 'pltly/plotly'
import {
  labelToggleOptions, legendModeToggleOptions, modeToggleOptions, Plot, PlotlyProvider, usePlotAreaWidth,
  valueToggleOptions, type ToggleOption,
} from 'pltly/react'
import { useDataTable } from 'pltly/react/datatable'

import { BACKENDS, type Backend } from './backends'
type XKind = 'years' | 'hours'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const loadPlotly = () => import('plotly-under-test' as string).then((m: any) => m.default ?? m)

const MODES: PlotMode[] = ['stack', 'group', 'lines']
const YEARS = Array.from({ length: 11 }, (_, i) => 2014 + i)
const series = (n: number): PlotSeries[] => [
  { name: 'Subway', color: '#4c78a8', at: (i: number) => 1_900_000 + 90_000 * ((i * 7) % 5) - (i === 6 ? 1_200_000 : 0) },
  { name: 'Rail', color: '#f58518', at: (i: number) => i === 3 ? null : 310_000 + 8_000 * ((i * 3) % 7) },
  { name: 'Bus', color: '#54a24b', at: (i: number) => 240_000 - 9_000 * i },
  { name: 'Bicycle', color: '#b279a2', at: (i: number) => 30_000 + 6_000 * i },
].map(({ at, ...s }) => ({ ...s, values: Array.from({ length: n }, (_, i) => at(i)) }))

interface View { x: XKind, mode: PlotMode, value: ValueMode, labels: LabelMode, legend: LegendMode, width: number }

/** The labels a panel drew, and the label buttons: all three, each it can't draw saying why. */
interface Fit { labels: LabelMode, labelOptions: LabelOption[] }

const LABEL_NAMES: Record<LabelMode, string> = { off: 'None', in: 'Inside', out: 'Above' }
const LABEL_OFF: Record<LabelOff, string> = {
  lines: 'lines have no value labels',
  total: 'every stack is 100%',
  narrow: 'the bars are too narrow here',
}

function Panel({ backend, view, onFit }: { backend: Backend, view: View, onFit: (fit: Fit) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const plotWidth = usePlotAreaWidth(ref)
  const { x, mode, value, labels, width } = view
  const xs = x === 'years' ? YEARS : HOUR_LABELS
  const data = series(xs.length)
  const plotHeight = 280
  const { traces, barmode, yaxis, uniformtext, annotations, labels: drawn, labelOptions } = seriesTraces(xs, data, { mode, value, labels, plotWidth, plotHeight })
  const fitKey = JSON.stringify({ labels: drawn, labelOptions })
  useEffect(() => onFit(JSON.parse(fitKey)), [fitKey, onFit])
  const { legend, marginB } = legendBelow({ names: data.map(s => s.name), plotWidth, plotHeight })
  const margin = { t: 10, r: 10, l: 50, b: marginB }
  const hours = hourTicks(plotWidth)
  const layout: Partial<Layout> = {
    barmode,
    yaxis,
    ...uniformtext && { uniformtext },
    annotations,
    xaxis: {
      tickmode: 'array',
      tickangle: 0,
      ...x === 'years'
        ? { ...yearTicks(YEARS[0], YEARS[YEARS.length - 1], plotWidth), range: [YEARS[0] - 0.5, YEARS[YEARS.length - 1] + 0.5] }
        : { tickvals: hours.idxs, ticktext: hours.text, range: [-0.5, 23.5] },
    },
    legend,
    margin,
  }
  const loaded = useLoaded(LATE)
  // The Table / CSV buttons at the right end of the panel's top row (`useDataTable`), the table under the plot
  const { buttons, panel } = useDataTable({ data: traces, layout, name: `Trips by mode, ${x}` })
  return (
    <div className="panel">
      <div className="tag-row" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 2, fontSize: 13, maxWidth: width }}>
        <p className="tag">{backend}: plot area <output data-width={backend}>{plotWidth}</output>px</p>
        {loaded && buttons}
      </div>
      {loaded
        ? (
          <div ref={ref} data-plot={backend} style={{ width, maxWidth: '100%' }}>
            <Plot backend={BACKENDS[backend]} soloMode={view.legend === 'solo' ? 'hide' : 'fade'} fadeOpacity={FADE_OPACITY} data={traces} layout={layout} style={{ height: margin.t + plotHeight + marginB }} />
          </div>
        )
        : <p>Loading…</p>}
      {loaded && panel}
    </div>
  )
}

/** False for `ms`, then true: a plot that mounts after its data loads. */
function useLoaded(ms: number): boolean {
  const [loaded, setLoaded] = useState(ms <= 0)
  useEffect(() => {
    if (ms <= 0) return
    const timer = setTimeout(() => setLoaded(true), ms)
    return () => clearTimeout(timer)
  }, [ms])
  return loaded
}

const params = new URLSearchParams(location.search)
const LATE = Number(params.get('late') ?? 0)

function useUrlState<T>(key: string, { encode, decode }: UrlCodec<T>): [T, (v: T) => void] {
  const [value, setValue] = useState(() => decode(params.get(key) ?? undefined))
  return [value, v => {
    setValue(v)
    const s = encode(v)
    if (s === undefined) params.delete(key)
    else params.set(key, s)
    history.replaceState(null, '', `?${params}`)
  }]
}

/** The kit's toggle options (`modeToggleOptions` etc.), as buttons: what an app's `tk-toggle` would draw. */
function Seg<T extends string>({ name, options, value, onChange }: { name: string, options: ToggleOption<T>[], value: T, onChange: (v: T) => void }) {
  return (
    <span className="seg" role="group" aria-label={name}>
      {options.map(o => (
        <button key={o.value} type="button" aria-label={o.value} title={o.tip} aria-pressed={o.value === value} disabled={o.disabled} onClick={() => onChange(o.value)}>
          {o.icon ?? o.label}
        </button>
      ))}
    </span>
  )
}

function App() {
  const [x, setX] = useUrlState<XKind>('x', { encode: v => v === 'years' ? undefined : v, decode: s => s === 'hours' ? s : 'years' })
  const [width, setWidth] = useUrlState<number>('w', { encode: v => v === 600 ? undefined : String(v), decode: s => Number(s ?? 600) })
  const [requestedMode, setMode] = useUrlState('m', modeParam)
  const [value, setValue] = useUrlState('v', valueParam)
  const [requestedLabels, setLabels] = useUrlState('t', labelParam)
  const [legend, setLegend] = useUrlState('lg', legendModeParam)
  const mode = resolveMode(requestedMode, MODES)
  const labels = resolveLabels(requestedLabels, labelModes(mode, value))
  const only = params.get('backend') as Backend | null
  const [fit, setFit] = useState<Fit>({ labels, labelOptions: labelOptions(mode, value) })
  const labelsOff = fit.labelOptions.flatMap(({ mode: m, off }) => off ? [`${LABEL_NAMES[m]}: ${LABEL_OFF[off]}`] : [])
  const view = { x, mode, value, labels, legend, width }
  return (
    <PlotlyProvider loader={loadPlotly}>
      <h1>pltly: plot kit</h1>
      <p className="intro">
        <code>seriesTraces</code>, <code>legendBelow</code> and fitted ticks, on both backends. Narrow the panels: ticks thin out before they
        overlap, value labels turn, then go only where they stand clear, and the legend stays the same distance below the axis.
      </p>
      <div className="controls">
        <Seg name="x axis" options={[{ value: 'years', label: 'Years' }, { value: 'hours', label: 'Hours' }]} value={x} onChange={setX} />
        <Seg name="mode" options={modeToggleOptions(MODES)} value={mode} onChange={setMode} />
        <Seg name="values" options={valueToggleOptions({ pctOf: `each ${x === 'years' ? 'year' : 'hour'}'s total` })} value={value} onChange={setValue} />
        <Seg name="labels" options={labelToggleOptions(fit.labelOptions)} value={fit.labels} onChange={setLabels} />
        <Seg name="legend click" options={legendModeToggleOptions(mode)} value={legend} onChange={setLegend} />
        <label>Width <input type="range" min={260} max={900} step={10} value={width} onChange={e => setWidth(Number(e.target.value))} /> {width}px</label>
      </div>
      <p className="labels-off" aria-label="labels off">{labelsOff.join('; ')}</p>
      <div className="pair">
        {(only ? [only] : ['plotly', 'svg'] as const).map(b => <Panel key={b} backend={b} view={view} onFit={setFit} />)}
      </div>
    </PlotlyProvider>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
