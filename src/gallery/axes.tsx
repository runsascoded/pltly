/** Axes and lines for the gallery (`gallery.test.tsx` draws them to `svg/`): the SVG backend's figures, laid out with
 *  `layoutScene` and drawn as `<SceneSvg>`, after the apps that draw them. */
import { SceneSvg } from '../svg/SvgPlot'
import { layoutScene } from '../svg/scene'
import type { Layout, Trace, Y2AxisLayout } from '../svg/schema'
import type { GalleryEnv, GalleryItem } from './pie'
import { interestPriority } from '../core/interest'
import type { LabelCoverage } from '../core/plot-modes'
import { barLabels } from '../plotly/bar-labels'

const { max } = Math

const W = 560
const H = 320

const figure = ({ font, measureText }: GalleryEnv, data: Trace[], layout: Layout, { width = W, height = H } = {}) => (
  <SceneSvg standalone scene={layoutScene(data, { width, height, font, ...layout }, { width, height, measureText })} />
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

/** crashes' Fatalities by Month: a bar per year, grouped by month, labeled by `barLabels`' coverage. */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const byMonth = (n: number, coverage: LabelCoverage, minSize?: number) => (env: GalleryEnv) => {
  const years = Array.from({ length: n }, (_, k) => 2026 - n + k)
  const series = years.map((year, k) => ({
    name: `'${String(year).slice(2)}`,
    values: MONTHS.map((_, i) => Math.round(42 + 10 * Math.sin((i - 3) * Math.PI / 6) + ((year * 7 + i * 11) % 17) + (k === n - 1 && i === 6 ? 15 : 0))),
  }))
  const labels = barLabels(series, coverage, { minSize })
  // each month's mean, as crashes draws it: a dark underlay, then a white line, over the bars
  const means = MONTHS.map((_, i) => series.reduce((sum, s) => sum + s.values[i], 0) / n)
  const shapes = means.flatMap((m, i) => [[4, 'rgba(0,0,0,0.5)'], [2, 'rgba(255,255,255,0.9)']].map(([width, color]) => ({
    type: 'line' as const, xref: 'x' as const, yref: 'y' as const, x0: i - 0.4, x1: i + 0.4, y0: m, y1: m, line: { width: width as number, color: color as string },
  })))
  // light to dark blue, oldest to latest
  const color = (k: number) => `hsl(212, 70%, ${72 - 47 * k / max(n - 1, 1)}%)`
  return figure(env, series.map(({ name, values }, k): Trace => ({ type: 'bar', name, x: MONTHS, y: values, marker: { color: color(k) }, ...labels.traces[k] })), {
    barmode: 'group',
    showlegend: false,
    margin: { l: 34, r: 6, t: 10 + labels.room, b: 26 },
    shapes,
    ...labels.layout,
  })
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
    desc: "pltly: every bar's count, turned. Where two overlap, the earlier year's gives way (`bartextpriority`), so the latest years keep theirs. Each month's mean line passes under the labels (`bartextlayer: 'above'`), which plotly would draw it over.",
    render: byMonth(8, 'all'),
  },
  {
    name: 'bars-coverage-all-26',
    title: '`minSize`: shrink before giving way',
    desc: 'pltly: 26 years, with `minSize: 7` (`bartextminsize`): a label that overlaps another shrinks, down to 7px, and gives way only if it still overlaps.',
    render: byMonth(26, 'all', 7),
  },
]
