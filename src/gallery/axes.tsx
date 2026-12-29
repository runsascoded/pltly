/** Axes and lines for the gallery (`gallery.test.tsx` draws them to `svg/`): the SVG backend's figures, laid out with
 *  `layoutScene` and drawn as `<SceneSvg>`, after the apps that draw them. */
import { SceneSvg } from '../svg/SvgPlot'
import { layoutScene, moduleOf } from '../svg/scene'
import type { ColorBar, Layout, Trace, Y2AxisLayout } from '../svg/schema'
import type { GalleryEnv, GalleryItem } from './pie'
import { interestPriority } from '../core/interest'
import type { LabelCoverage } from '../core/plot-modes'
import { barLabels } from '../plotly/bar-labels'
import { withMeans } from '../plotly/means'
import { heatmap, strip, type SvgModule } from '../svg/modules'
import type { ColorbarRenderOpts } from '../svg/useColorbarHighlight'
import { alignIcon, eyeIcon } from '../svg/legendButtons'

const { floor, max, round } = Math

const W = 560
const H = 320

const figure = ({ font, measureText }: GalleryEnv, data: Trace[], layout: Layout, { width = W, height = H, modules, colorbar }: { width?: number, height?: number, modules?: SvgModule[], colorbar?: ColorbarRenderOpts } = {}) => (
  <SceneSvg standalone scene={layoutScene(data, { width, height, font, ...layout }, { width, height, measureText, modules })} colorbar={colorbar} heatmap={moduleOf(modules, 'heatmap')} />
)

// crashes' "Car Crash Deaths": deaths by year (stacked bars), and the state's population (a line on a right y2)
const years = Array.from({ length: 14 }, (_, i) => 2008 + i)
const drivers = [590, 584, 556, 627, 589, 542, 556, 562, 604, 624, 563, 558, 586, 697]
const pedestrians = [158, 142, 141, 142, 162, 132, 170, 173, 166, 183, 175, 190, 175, 220]
const population = years.map((_, i) => 8_711_090 + i * 41_230)
const deaths = (y2: Y2AxisLayout) => (env: GalleryEnv) => figure(env, [
  { type: 'bar', name: 'Drivers', x: years, y: drivers, marker: { color: '#EF553B' } },
  { type: 'bar', name: 'Pedestrians', x: years, y: pedestrians, marker: { color: '#636EFA' } },
  { type: 'scatter', mode: 'lines', name: 'Population', x: years, y: population, yaxis: 'y2', line: { color: '#888', width: 2, dash: 'dot' } },
], {
  barmode: 'stack',
  showlegend: true,
  legend: { orientation: 'h', x: 0.5, xanchor: 'center', y: -0.15 },
  margin: { l: 50, r: 60, t: 20, b: 40 },
  yaxis: { rangemode: 'tozero', title: { text: 'deaths' } },
  yaxis2: { overlaying: 'y', side: 'right', tickformat: '~s', rangemode: 'tozero', automargin: true, tickfont: { color: '#888' }, title: { text: 'population', font: { color: '#888' } }, ...y2 },
})

// crashes' "Last 12 Months": a line per 365-day window (here July to June), each colored by calendar year, so the
// same year has the same color on both lines it's on: the year before's to Jan 1, its own after (the legend's)
const day = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
const windowDays = Array.from({ length: 365 }, (_, i) => day('2025-07-01', i))
/** A deterministic daily count: about `rate` a day, with a weekly and a yearly swing. */
const cumulative = (rate: number, seed: number) => {
  let total = 0
  return windowDays.map((_, i) => total += rate * (1 + 0.35 * Math.sin((i + seed) / 58) + 0.25 * Math.sin((i * 7 + seed) / 3.1)))
}
const YEAR_COLORS: Record<number, string> = { 2023: '#9ecae1', 2024: '#4292c6', 2025: '#08519c', 2026: '#e6550d' }
const twelveMonths = (env: GalleryEnv) => figure(env, [2024, 2025, 2026].map((year, i): Trace => ({
  type: 'scatter',
  mode: 'lines',
  name: `'${String(year).slice(2)}`,
  x: windowDays,
  y: cumulative(1.6 + 0.15 * i, 11 * i),
  line: {
    color: YEAR_COLORS[year],
    width: year === 2026 ? 3 : 2,
    // (every window drawn over the latest's dates, so its Jan 1 is at 2026's)
    segments: [{ x: windowDays[0], color: YEAR_COLORS[year - 1] }, { x: '2026-01-01', color: YEAR_COLORS[year] }],
  },
})), {
  showlegend: true,
  legend: { orientation: 'h', x: 0.5, xanchor: 'center', y: -0.12 },
  margin: { l: 50, r: 20, t: 20, b: 40 },
  xaxis: { range: [windowDays[0], windowDays[364]] },
  yaxis: { rangemode: 'tozero', title: { text: 'deaths (cumulative)' } },
  shapes: [{ type: 'line', xref: 'x', yref: 'paper', x0: '2026-01-01', x1: '2026-01-01', y0: 0, y1: 1, line: { color: '#888', width: 1, dash: 'dot' } }],
})

/** crashes' Car Crash Deaths on a phone: 26 stacked bars, inside labels, each year's total above (an annotation,
 *  ranked by `interestPriority`). */
const crashYears = Array.from({ length: 26 }, (_, i) => 2001 + i)
const wave = (k: number, amp: number, base: number) => crashYears.map((y, i) => Math.round(base + amp * Math.sin(i * 0.7 + k) - (y === 2020 ? base * 0.25 : 0) + ((i * 37 + k * 11) % 23)))
const kinds: [string, number[]][] = [['Drivers', wave(0, 40, 330)], ['Passengers', wave(1, 25, 120)], ['Pedestrians', wave(2, 20, 150)], ['Cyclists', wave(3, 4, 14)]]
const totals = crashYears.map((_, i) => kinds.reduce((s, [, ys]) => s + ys[i], 0))
const totalPriority = interestPriority(totals)
const crowded = (bartextpriority?: number) => (env: GalleryEnv) => figure(env, kinds.map(([name, y]): Trace => ({ type: 'bar', name, x: crashYears, y, texttemplate: '%{y}', textposition: 'inside' })), {
  barmode: 'stack',
  showlegend: false,
  margin: { l: 34, r: 6, t: 20, b: 30 },
  uniformtext: { mode: 'hide', minsize: 7 },
  bartextpad: 'scaled',
  annotationoverlap: 'hide',
  bartextpriority,
  annotations: crashYears.map((x, i) => ({ x, y: totals[i], text: `${totals[i]}`, showarrow: false, yanchor: 'bottom', font: { size: 11 }, priority: totalPriority[i] })),
}, { width: 360, height: 300 })

const UNIFORM_YEARS = Array.from({ length: 16 }, (_, i) => 2010 + i)
const covidDip = (year: number) => year === 2020 ? 0.8 : 1
const SEVERITY: [string, number[]][] = [
  ['Fatal', UNIFORM_YEARS.map((y, i) => Math.round((550 + (i * 37) % 120) * covidDip(y)))],
  ['Injury', UNIFORM_YEARS.map((y, i) => Math.round((62_000 + (i * 7919) % 23_000) * covidDip(y)))],
  ['Other', UNIFORM_YEARS.map((y, i) => Math.round((205_000 + (i * 104_729) % 35_000) * covidDip(y)))],
]
/** NJ's 21 counties, by rough share of its crashes. */
const COUNTY_SHARES: [string, number][] = [
  ['Middlesex', 10], ['Bergen', 10], ['Essex', 9], ['Monmouth', 8], ['Ocean', 7], ['Hudson', 6], ['Morris', 6], ['Camden', 6], ['Union', 6], ['Passaic', 6], ['Burlington', 5],
  ['Mercer', 4], ['Gloucester', 4], ['Somerset', 4], ['Atlantic', 3.5], ['Cumberland', 2], ['Sussex', 1.5], ['Hunterdon', 1.5], ['Warren', 1.2], ['Cape May', 1.2], ['Salem', 0.8],
]
const COUNTIES: [string, number[]][] = COUNTY_SHARES.map(([name, share], k) => [name, UNIFORM_YEARS.map((y, i) => Math.round(share * 2800 * (0.9 + ((i * 31 + k * 17) % 20) / 100) * covidDip(y)))])
const thousands = (v: number) => v >= 1000 ? `${Math.round(v / 1000)}k` : `${v}`
/** crashes' NJ DOT crashes, stacked, labeled inside: `uniformtext`, labels under 7px hidden, in a `scope`. */
const uniform = (series: [string, number[]][], scope?: 'trace') => (env: GalleryEnv) => figure(env, series.map(([name, y]): Trace => ({
  type: 'bar', name, x: UNIFORM_YEARS, y, text: y.map(thousands), textposition: 'inside', textangle: 0,
})), {
  barmode: 'stack',
  showlegend: series.length < 5,
  legend: { orientation: 'h', y: -0.12 },
  margin: { l: 44, r: 6, t: 10, b: series.length < 5 ? 50 : 30 },
  uniformtext: { mode: 'hide', minsize: 7, ...scope && { scope } },
}, { height: 300 })

/** A town's traffic deaths, by victim type (crashes' Wanaque): most years one, or none. */
const TOWN_YEARS = Array.from({ length: 18 }, (_, i) => 2008 + i)
const TOWN_DEATHS: [string, number[]][] = [
  ['Driver', [1, 0, 1, 1, 0, 2, 0, 1, 0, 1, 1, 0, 1, 0, 2, 1, 0, 1]],
  ['Passenger', [0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]],
  ['Pedestrian', [0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0]],
  ['Cyclist', [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]],
]
/** Each year's total over its stack (`layout.stacktotals`), and labels inside, but not in a year's only segment. */
const townTotals = (env: GalleryEnv) => figure(env, TOWN_DEATHS.map(([name, y]): Trace => ({
  type: 'bar', name, x: TOWN_YEARS, y, texttemplate: '%{y}', textposition: 'inside', textangle: 0,
})), {
  barmode: 'stack',
  legend: { orientation: 'h', y: -0.12 },
  margin: { l: 30, r: 6, t: 10, b: 50 },
  stacktotals: {},
}, { height: 300 })

/** crashes' Fatalities by Month: a bar per year, grouped by month, labeled by `barLabels`' coverage. */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const byMonth = (n: number, coverage: LabelCoverage, minSize?: number) => (env: GalleryEnv) => {
  const years = Array.from({ length: n }, (_, k) => 2026 - n + k)
  const series = years.map((year, k) => ({
    name: `'${String(year).slice(2)}`,
    values: MONTHS.map((_, i) => Math.round(42 + 10 * Math.sin((i - 3) * Math.PI / 6) + ((year * 7 + i * 11) % 17) + (k === n - 1 && i === 6 ? 15 : 0))),
  }))
  const labels = barLabels(series, coverage, { minSize })
  // light to dark blue, oldest to latest
  const color = (k: number) => `hsl(212, 70%, ${72 - 47 * k / max(n - 1, 1)}%)`
  return figure(env, series.map(({ name, values }, k): Trace => ({ type: 'bar', name, x: MONTHS, y: values, marker: { color: color(k) }, ...labels.traces[k] })), {
    barmode: 'group',
    showlegend: false,
    margin: { l: 34, r: 6, t: 10 + labels.room, b: 26 },
    // each month's mean, as crashes draws it: a white line over a dark underlay
    groupmeans: { line: { color: 'rgba(255,255,255,0.9)', opacity: 1 }, underlay: { color: 'rgba(0,0,0,0.5)', width: 4, opacity: 1 } },
    ...labels.layout,
  })
}

/** path's rides by month: 15 years' bars a month, one year's values over its (`activeStyle`'s), on a phone or not */
const RIDE_YEARS = Array.from({ length: 15 }, (_, k) => 2011 + k)
const rides = (width: number, to: 'bar' | 'position', active = 2016) => (env: GalleryEnv) => figure(env, RIDE_YEARS.map((year, k): Trace => {
  const y = MONTHS.map((_, i) => Math.round(1000 * (300 + 40 * Math.sin((i - 2) * Math.PI / 6) + ((year * 7 + i * 13) % 23) - (year === 2020 && i > 2 ? 150 : 0))))
  const on = year === active
  return {
    type: 'bar', name: String(year), x: MONTHS, y,
    marker: { color: on ? '#8c564b' : `hsla(${k * 24}, 50%, 70%, 0.5)` },
    ...on && { width: 0.25, zorder: 100, text: y.map(v => `<b>${round(v / 1000)}k</b>`), textposition: 'outside', textfont: { size: 14 }, cliponaxis: false, constraintextto: to },
  }
}), {
  barmode: 'group',
  showlegend: false,
  margin: { l: 40, r: 6, t: 24, b: 26 },
  // (narrow: month names that fit flat)
  ...width < 400 && { xaxis: { tickfont: { size: 10 } }, yaxis: { tickfont: { size: 10 } } },
  uniformtext: { mode: 'show', scope: 'trace' },
}, { width, height: 240 })

/** path's rides by month, 2021–26 (2026 through September), the 4 years before counted in 5-year means (`withMeans`). */
const MEAN_YEARS = Array.from({ length: 10 }, (_, k) => 2017 + k)
const MEAN_VALUES = MEAN_YEARS.map((year, k) => MONTHS.map((_, i) => year === 2026 && i > 8 ? null : Math.round(40 + 10 * Math.sin((i - 3) * Math.PI / 6) + ((year * 7 + i * 11) % 17) + 2 * k)))
const means = (plot: 'group' | 'lines') => (env: GalleryEnv) => {
  const shown = MEAN_YEARS.slice(4)
  // light to dark blue, oldest to latest
  const color = (k: number) => `hsl(212, 70%, ${72 - 47 * k / (shown.length - 1)}%)`
  const traces = shown.map((year, k): Trace => {
    const name = `'${String(year).slice(2)}`
    const y = MEAN_VALUES[k + 4]
    return plot === 'group'
      ? { type: 'bar', name, x: MONTHS, y, marker: { color: color(k) } }
      : { type: 'scatter', mode: 'lines', name, x: MONTHS, y, line: { color: color(k), width: 2 } }
  })
  const { data, layout } = withMeans(traces, { mode: '5', plot, prior: MEAN_VALUES.slice(0, 4) })
  return figure(env, data, { barmode: 'group', showlegend: false, margin: { l: 34, r: plot === 'lines' ? 18 : 6, t: 10, b: 26 }, ...layout })
}

// crashes' /days, by week: a row per year, each moving day marked on its row, its legend item over its median week
const DAY_YEARS = Array.from({ length: 10 }, (_, i) => 2015 + i)
const weekOf = (y: number, m: number, d: number) => (Date.UTC(y, m, d) - Date.UTC(y, 0, 1)) / 6048e5
/** The `n`th (from 1; -1: last) weekday `wd` (0: Sunday) of month `m`, as a week of the year */
const nthWeek = (y: number, m: number, wd: number, n: number) => {
  if (n < 0) {
    const last = new Date(Date.UTC(y, m + 1, 0))
    return weekOf(y, m, last.getUTCDate() - (last.getUTCDay() - wd + 7) % 7)
  }
  return weekOf(y, m, 1 + (wd - new Date(Date.UTC(y, m, 1)).getUTCDay() + 7) % 7 + 7 * (n - 1))
}
const MOVING_DAYS: [string, string, (y: number) => number][] = [
  ['DST starts', '#00b894', y => nthWeek(y, 2, 0, 2)],
  ['Memorial Day', '#e24d8b', y => nthWeek(y, 4, 1, -1)],
  ['Labor Day', '#008a17', y => nthWeek(y, 8, 1, 1)],
  ['Halloween', '#d28e05', y => weekOf(y, 9, 31)],
  ['DST ends', '#f47230', y => nthWeek(y, 10, 0, 1)],
  ['Thanksgiving', '#6a4ce2', y => nthWeek(y, 10, 4, 4)],
]
const daysByWeek = (width: number, font: number, poles?: 'bent') => (env: GalleryEnv) => figure(env, [{
  type: 'heatmap', x: Array.from({ length: 53 }, (_, i) => i), y: DAY_YEARS, ygap: 1, colorscale: 'Blues', showscale: false,
  z: DAY_YEARS.map(y => Array.from({ length: 53 }, (_, w) => 2100 + 700 * Math.sin(w / 8.3) + ((w * 37 + y * 11) % 400))),
}], {
  margin: { t: 10, r: 10, b: 30, l: 44 },
  showlegend: true,
  legend: { placement: 'x', font: { size: font }, ...poles && { poles } },
  xaxis: { range: [-0.5, 52.5], showgrid: false, zeroline: false, tickmode: 'array', tickvals: [2, 15, 28, 41], ticktext: ['Jan', 'Apr', 'Jul', 'Oct'] },
  yaxis: { range: [2014.5, 2024.5], dtick: 2, showgrid: false, zeroline: false },
  shapes: MOVING_DAYS.flatMap(([name, color, week]) => DAY_YEARS.map((y, i) => ({
    type: 'line' as const, x0: floor(week(y)), x1: floor(week(y)), y0: y + 0.5, y1: y + 0.2, line: { color, width: 3 },
    legendgroup: name, ...i === 0 && { name, showlegend: true, legendx: floor([...DAY_YEARS.map(week)].sort((a, b) => a - b)[5]) },
  }))),
}, { width, height: 300, modules: [heatmap, strip] })

// crashes by month, a row per year; `zmax` under the worst months, which are colored (and match) as it
const CB_YEARS = Array.from({ length: 8 }, (_, i) => 2017 + i)
const monthCrashes = (env: GalleryEnv, highlight: 'near' | 'above', z: number | null, { width, colorbar }: { width?: number, colorbar?: ColorBar } = {}) => figure(env, [{
  type: 'heatmap', x: MONTHS, y: CB_YEARS, ygap: 2, colorscale: 'Blues', reversescale: true, zmin: 200, zmax: 600,
  z: CB_YEARS.map(y => MONTHS.map((_, m) => round(380 + 140 * Math.sin((m - 3) * Math.PI / 6) + ((y * 31 + m * 17) % 90) - (y === 2020 && m > 2 && m < 6 ? 160 : 0)))),
  colorbar: { title: { text: 'Crashes' }, highlight, ...colorbar },
}], {
  margin: { t: 10, r: 10, b: 30, l: 44 },
  yaxis: { dtick: 1, showgrid: false },
  xaxis: { showgrid: false },
}, { width, height: 300, modules: [heatmap], colorbar: z === null ? undefined : { active: { trace: 0, z } } })

// three series; on each legend item an eye (Injuries' off: not drawn) and an "align" button (Deaths', pressed)
const buttonsFigure = ({ font, measureText }: GalleryEnv) => {
  const names = ['Crashes', 'Injuries', 'Deaths']
  const data: Trace[] = names.map((name, i) => ({
    type: 'scatter', mode: 'lines', name, x: MONTHS, y: MONTHS.map((_, m) => round(20 * (i + 1) + 8 * Math.sin((m + 3 * i) / 2))),
    ...name === 'Injuries' && { visible: 'legendonly' as const },
  }))
  const layout: Layout = { width: W, height: 240, font, margin: { t: 10, r: 10, b: 30, l: 40 }, showlegend: true, legend: { showall: true }, xaxis: { showgrid: false } }
  const scene = layoutScene(data, layout, { width: W, height: 240, measureText, legendButtons: { count: 2, size: 16, toggles: true } })
  const icons = [eyeIcon, alignIcon]
  return (
    <SceneSvg standalone scene={scene} legend={{
      buttons: {
        key: k => ['marks', 'align'][k],
        icon: (_, k, state) => icons[k](state),
        pressed: (i, k) => k === 0 ? i !== 1 : i === 2,
        label: (i, k) => `${names[i]}: ${['marks', 'line up'][k]}`,
      },
      hollow: i => i === 1,
    }} />
  )
}

export const AXES_GALLERY: GalleryItem[] = [
  {
    name: 'axes-y2-own-ticks',
    title: 'A second y axis, on its own ticks',
    desc: "The population axis picks its own ticks (2M, 4M, …), which don't line up with the deaths axis's gridlines.",
    render: deaths({}),
  },
  {
    name: 'axes-y2-sync',
    title: "`tickmode: 'sync'`: y2's ticks at y's",
    desc: "As plotly draws it: the population axis's ticks go where the deaths axis's are, so they share its gridlines, labeled with whatever values fall there.",
    render: deaths({ tickmode: 'sync' }),
  },
  {
    name: 'axes-y2-syncround',
    title: "`syncround`: and round values there",
    desc: "pltly: the population axis's range stretches until the values at the shared ticks are round (steps of 1, 2, 2.5 or 5 × 10ⁿ), with both axes' zeros together.",
    render: deaths({ tickmode: 'sync', syncround: true }),
  },
  {
    name: 'lines-segments',
    title: '`line.segments`: one line, two colors',
    desc: "pltly: each 12-month line takes the calendar year's color: the year before's up to Jan 1 (dotted), its own after, which the legend shows. Each stays one trace, for hover, the legend and pins.",
    render: twelveMonths,
  },
  {
    name: 'bars-crowded-totals',
    title: "`annotationoverlap: 'hide'`: totals give way to each other",
    desc: 'pltly: on a phone, the totals above the bars that would overlap give way, keeping the latest year, the max and min, then peaks and troughs (`interestPriority`). But a total can still cover the top label of the bar beside it.',
    render: crowded(),
  },
  {
    name: 'bars-crowded-labels',
    title: '`bartextpriority`: and labels to totals',
    desc: 'pltly: with `bartextpriority: -1`, the inside labels take part too, below every total, so the labels a total covers give way to it.',
    render: crowded(-1),
  },
  {
    name: 'bars-coverage-highs',
    title: "`barLabels(…, 'highs')`: each month's highest year",
    desc: "pltly: crashes' Fatalities by Month, 8 years. Over each month's highest bar (ties: the later year), its count and year, wider than the bar: one label per month, at any density. `room` grows the top margin for the two lines.",
    render: byMonth(8, 'highs'),
  },
  {
    name: 'bars-coverage-all',
    title: "`barLabels(…, 'all')`: every bar's count, where it fits",
    desc: "pltly: every bar's count, turned. Where two overlap, the earlier year's gives way (`bartextpriority`), so the latest years keep theirs. Each month's mean line (`groupmeans`) passes under the labels (`bartextlayer: 'above'`), which plotly would draw it over.",
    render: byMonth(8, 'all'),
  },
  {
    name: 'bars-coverage-all-26',
    title: '`minSize`: shrink before giving way',
    desc: 'pltly: 26 years, with `minSize: 7` (`bartextminsize`): a label that overlaps another shrinks, down to 7px, and gives way only if it still overlaps.',
    render: byMonth(26, 'all', 7),
  },
  {
    name: 'means-window-bars',
    title: "`withMeans(…, { mode: '5' })`: each year's 5-year mean",
    desc: "pltly: a mean picker's 5-year mode (`meanToggleOptions`, `?ma=5`). Each year's bar is topped by its mean with the 4 years before it (`groupmeans.window`), joined across the years; the 4 years before 2021 count, as hidden traces, so 2021 has one too. 2026 is still in progress: from October, no bar and no mean.",
    render: means('group'),
  },
  {
    name: 'means-window-lines',
    title: "`plot: 'lines'`: the latest 5 years' mean",
    desc: "pltly: the same years as lines, and one dotted line through the latest 5 years' mean at each month, the right end of the bars' trailing lines. From October, which 2026 hasn't reached, it's 2021–25's.",
    render: means('lines'),
  },
  {
    name: 'bars-uniform-plot',
    title: "`uniformtext`: one label size for the plot",
    desc: "plotly's: every label at the size of the one that shrinks most to fit its bar, those under 7px hidden. Injury's short labels shrink to the size of Other's long ones.",
    render: uniform(SEVERITY),
  },
  {
    name: 'bars-uniform-trace',
    title: "`uniformtext.scope: 'trace'`: one per series",
    desc: "pltly: each series' labels share a size, so Injury's are as large as they fit and Other's no smaller than they need. Labels under 7px still hide.",
    render: uniform(SEVERITY, 'trace'),
  },
  {
    name: 'bars-uniform-counties',
    title: "`scope: 'trace'`, 21 series",
    desc: "pltly: stacked by county, each county's labels at one size, those under 7px hidden. With `mode: false`, dozens would show at 0–6px; plot-wide, all would shrink to the tightest county's.",
    render: uniform(COUNTIES, 'trace'),
  },
  {
    name: 'bars-stack-totals',
    title: '`stacktotals`: totals over stacks',
    desc: "pltly: each year's total over its stack, summed over the drawn traces (`legendonly` ones left out). A year with one victim type keeps no label inside, as its total says the same (`soletext: 'hide'`, the default); 2011, 2017, 2018 and 2023 keep theirs.",
    render: townTotals,
  },
  {
    name: 'legend-at-x',
    title: "`legend.placement: 'x'`: each item over its x",
    desc: "pltly: crashes' /days by week. Each moving day's item stands over its median week (`legendx`), a line down to the rows; Halloween and DST ends, a week apart, and Thanksgiving step up leftward, and no line crosses an item.",
    render: daysByWeek(W, 12),
  },
  {
    name: 'legend-at-x-narrow',
    title: '…on a phone',
    desc: 'The same at 340px: more of the items overlap, so more tiers, each still over its week.',
    render: daysByWeek(340, 11),
  },
  {
    name: 'legend-at-x-bent',
    title: "…with `poles: 'bent'`",
    desc: "pltly: at 340px, the items in 2 rows, each as near over its week as it goes; a pole that doesn't stand over its week drops (through a gap in the row below) to a band over the plot, runs across it to its week, then down. The runs' lanes are ordered so none crosses another pole (runs apart share one).",
    render: daysByWeek(340, 11, 'bent'),
  },
  {
    name: 'bars-position-room',
    title: "`constraintextto: 'position'`: labels as wide as their month",
    desc: "pltly: path's rides, 2016's values over its bars. Each label may be as wide as its month, less 3px, not its bar (plotly's `constraintext`), so here they're all full size (14px).",
    render: rides(W, 'position'),
  },
  {
    name: 'bars-position-room-phone',
    title: '…on a phone',
    desc: "At 340px, a month is 24px: the labels shrink to fit it, all alike (`uniformtext` `scope: 'trace'`), with no two touching.",
    render: rides(340, 'position'),
  },
  {
    name: 'bars-position-room-bar',
    title: "…and plotly's: each label as wide as its bar",
    desc: "`constraintextto: 'bar'` (the default): each label fits its 4px bar, so all shrink to a few pixels.",
    render: rides(340, 'bar'),
  },
  {
    name: 'bars-position-room-end',
    title: '…with the last year',
    desc: "2025's bars are right of their months' middles, so Dec's label would run past the plot's end. The labels all shift in together, keeping one offset from their bars and one size.",
    render: rides(340, 'position', 2025),
  },
  {
    name: 'colorbar-highlight-near',
    title: "`colorbar.highlight`: the cells near a value",
    desc: 'pltly: hovering the colorbar at 450 (or dragging along it, or its arrow keys) keeps the months within 5% of the range of it (430–470), and fades the rest, and the bar outside that range.',
    render: env => monthCrashes(env, 'near', 450),
  },
  {
    name: 'colorbar-highlight-above',
    title: "`highlight: 'above'`: at or above it",
    desc: "The months of 520 or more, including those past `zmax` (600), which are colored, and match, as 600.",
    render: env => monthCrashes(env, 'above', 520),
  },
  {
    name: 'colorbar-h-under',
    title: "`colorbar.orientation: 'h'`, under the plot, on a phone",
    desc: "pltly: the bar along the figure's foot (`yref: 'container'`, `y: 0`, `yanchor: 'bottom'`), its height added to the bottom margin under the x axis's labels, so the heatmap takes the width. Hovered at 450, as above: the marker's label goes over the bar, the plot's side.",
    render: env => monthCrashes(env, 'near', 450, { width: 360, colorbar: { orientation: 'h', yref: 'container', y: 0, yanchor: 'bottom', thickness: 12 } }),
  },
  {
    name: 'colorbar-h-over',
    title: "…over the plot: plotly's default place",
    desc: "`orientation: 'h'` alone: `y` 1.02, anchored at the bar's bottom, pushing the top margin; the title past the bar's right end (plotly's default `side` for a horizontal bar).",
    render: env => monthCrashes(env, 'near', null, { colorbar: { orientation: 'h' } }),
  },
  {
    name: 'legend-buttons',
    title: '`legendButtons`: buttons on each legend item, in place of its swatch',
    desc: "pltly: an eye (`eyeIcon`, `click: 'toggle'`) that shows or hides its line, struck through while it's hidden (Injuries), and an app's own button (`alignIcon`), pressed for Deaths. Each is its own hit region, with its own tip, click and `aria-pressed`; a button that toggles makes `showall`'s \"Hide all\".",
    render: buttonsFigure,
  },
]
