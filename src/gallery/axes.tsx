/** Axes for the gallery (`gallery.test.tsx` draws them to `svg/`): the SVG backend's figures, laid out with
 *  `layoutScene` and drawn as `<SceneSvg>`, after the apps that draw them. */
import { SceneSvg } from '../svg/SvgPlot'
import { layoutScene } from '../svg/scene'
import type { Layout, Trace, Y2AxisLayout } from '../svg/schema'
import type { GalleryEnv, GalleryItem } from './pie'

const W = 560
const H = 320

const figure = ({ font, measureText }: GalleryEnv, data: Trace[], layout: Layout) => (
  <SceneSvg standalone scene={layoutScene(data, { width: W, height: H, font, ...layout }, { width: W, height: H, measureText })} />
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
]
