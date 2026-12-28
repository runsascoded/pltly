// A by-month plot's means on both backends: `withMeans` (each month's mean over the years shown, a trailing window,
// or none), picked with `meanToggleOptions` and kept in the URL by `meanParam`. URL params: `m` (`modeParam`: grouped
// bars or lines), `ma` (`meanParam`), `from` (the first year shown; those before count in the windows), `backend`
// (only that one).
import './page-theme'
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { MEAN_MODES, meanParam, modeParam, resolveMeanMode, resolveMode, type MeanMode, type PlotMode, type UrlCodec } from 'pltly/core'
import { withMeans } from 'pltly/plotly'
import { meanToggleOptions, modeToggleOptions, Plot, PlotlyProvider, useTheme, type ToggleOption } from 'pltly/react'

import { BACKENDS, type Backend } from './backends'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const loadPlotly = () => import('plotly-under-test' as string).then((m: any) => m.default ?? m)

const MODES: PlotMode[] = ['group', 'lines']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const YEARS = Array.from({ length: 12 }, (_, k) => 2015 + k)
/** Rides by month (thousands), 2015–26; 2026 through September. */
const VALUES = YEARS.map((year, k) => MONTHS.map((_, i) => year === 2026 && i > 8 ? null : Math.round(40 + 10 * Math.sin((i - 3) * Math.PI / 6) + ((year * 7 + i * 11) % 17) + 2 * k)))
const FROM = YEARS.slice(1, -1)

interface View { mode: PlotMode, means: MeanMode, from: number }

function Panel({ backend, view }: { backend: Backend, view: View }) {
  const { mode, from } = view
  const { theme } = useTheme()
  const first = YEARS.indexOf(from)
  const shown = YEARS.slice(first)
  // light to dark blue, oldest to latest
  const color = (k: number) => `hsl(212, 70%, ${72 - 47 * k / Math.max(shown.length - 1, 1)}%)`
  const years = shown.map((year, k) => {
    const name = String(year)
    const y = VALUES[first + k]
    return mode === 'lines'
      ? { type: 'scatter' as const, mode: 'lines' as const, name, x: MONTHS, y, line: { color: color(k), width: 2 } }
      : { type: 'bar' as const, name, x: MONTHS, y, marker: { color: color(k) } }
  })
  const { data, layout } = withMeans(years, {
    mode: view.means,
    plot: mode === 'lines' ? 'lines' : 'group',
    prior: VALUES.slice(0, first),
    showlegend: true,
    theme,
  })
  return (
    <div className="panel">
      <p className="tag">{backend}</p>
      <div data-plot={backend} style={{ width: 600, maxWidth: '100%' }}>
        <Plot
          backend={BACKENDS[backend]}
          data={data}
          layout={{ barmode: 'group', hovermode: 'x unified', hoverlabel: { bgcolor: theme.bg, bordercolor: theme.grid, font: { color: theme.font } }, margin: { t: 10, r: 10, l: 40, b: 30 }, yaxis: { rangemode: 'tozero' }, ...layout }}
          style={{ height: 320 }}
        />
      </div>
    </div>
  )
}

const params = new URLSearchParams(location.search)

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

/** The kit's toggle options, as buttons: what an app's `tk-toggle` would draw. */
function Seg<T extends string>({ name, options, value, onChange }: { name: string, options: ToggleOption<T>[], value: T, onChange: (v: T) => void }) {
  return (
    <span className="seg" role="group" aria-label={name}>
      {options.map(o => (
        <button key={o.value} type="button" aria-label={o.label} title={o.tip} aria-pressed={o.value === value} disabled={o.disabled} onClick={() => onChange(o.value)}>
          {o.icon ?? o.label}
        </button>
      ))}
    </span>
  )
}

function App() {
  const [requestedMode, setMode] = useUrlState('m', modeParam)
  const [requestedMeans, setMeans] = useUrlState('ma', meanParam)
  const [from, setFrom] = useUrlState<number>('from', { encode: v => v === 2021 ? undefined : String(v), decode: s => FROM.includes(Number(s)) ? Number(s) : 2021 })
  const mode = resolveMode(requestedMode, MODES)
  const means = resolveMeanMode(requestedMeans, MEAN_MODES)
  const only = params.get('backend') as Backend | null
  const view = { mode, means, from }
  return (
    <PlotlyProvider loader={loadPlotly}>
      <h1>pltly: means</h1>
      <p className="intro">
        <code>withMeans</code>: each month&apos;s mean over the years shown, each year&apos;s trailing mean, or none, as grouped bars or a line per
        year. The years before the first shown count in the windows. Grouped bars&apos; mean lines are the SVG backend&apos;s (<code>groupmeans</code>);
        the hover rows&apos; means show on both.
      </p>
      <div className="controls">
        <Seg name="mode" options={modeToggleOptions(MODES)} value={mode} onChange={setMode} />
        <Seg name="means" options={meanToggleOptions(MEAN_MODES)} value={means} onChange={setMeans} />
        <label>From <select aria-label="from" value={from} onChange={e => setFrom(Number(e.target.value))}>{FROM.map(y => <option key={y} value={y}>{y}</option>)}</select></label>
      </div>
      <div className="pair">
        {(only ? [only] : ['plotly', 'svg'] as const).map(b => <Panel key={b} backend={b} view={view} />)}
      </div>
    </PlotlyProvider>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
