// Figures rendered by both plotly and `<SvgPlot>` for the scene-parity harness
// (`e2e/svg-scene-parity.spec.ts`) and the side-by-side review page (`demo/svg.html`).
// Shapes are drawn from specs/plotly-usage-inventory.md §a (path / ctbk / crashes).
import { legendBelow } from '../../src/plotly/legend-below'
import { seriesTraces, type SeriesTracesOpts } from '../../src/plotly/series-traces'
import type { Layout, Trace } from '../../src/svg/schema'
import { HHVS_VIEWS, hhvsData, hhvsSceneLayout } from './hhvs-fixtures'

export interface SvgConfig {
  name: string
  /** What the config exercises (shown on the review page). */
  note: string
  data: Trace[]
  layout: Layout
}

const W = 600
const H = 360
const MARGIN = { l: 60, r: 20, t: 20, b: 50 }
const base = (layout: Layout = {}): Layout => ({ width: W, height: H, margin: MARGIN, showlegend: false, ...layout })

const range = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i))
const days = (start: string, n: number, step = 1): string[] => {
  const t0 = Date.parse(`${start}T00:00:00Z`)
  return range(n, i => t0 + i * step * 86_400_000).map(t => new Date(t).toISOString().slice(0, 10))
}
const months = (start: string, n: number): string[] => {
  const [y0, m0] = start.split('-').map(Number)
  return range(n, i => {
    const m = m0 - 1 + i
    return `${y0 + Math.floor(m / 12)}-${String(m % 12 + 1).padStart(2, '0')}-01`
  })
}
// Deterministic pseudo-random walk (no Math.random: configs must be identical across runs)
const walk = (n: number, seed: number, scale = 10, start = 50) => {
  let s = seed
  let v = start
  return range(n, () => {
    s = (s * 16807) % 2147483647
    v += ((s / 2147483647) - 0.5) * scale
    return Math.round(v * 100) / 100
  })
}

/** Deterministic samples, about normal (Box–Muller, over `walk`'s generator), to 2 decimals. */
export const samples = (n: number, seed: number, mean = 0, sd = 1) => {
  let s = seed
  const u = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
  return range(n, () => Math.round((mean + sd * Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u())) * 100) / 100)
}
/** Whole numbers, skewed (tomat's atoms per material). */
export const atomCounts = samples(400, 13, 2.4, 0.7).map(v => Math.max(1, Math.round(Math.exp(v))))
/** Grid sizes (tomat's max(nx, ny, nz)), and their cubes (n_voxels). */
export const maxDims = samples(300, 31, 80, 30).map(v => Math.max(8, Math.round(v)))
export const nVoxels = maxDims.map(d => d ** 3)

/** tomat's atoms-vs-voxels scatter: whole atom counts, and grid sizes cubed that grow with them; `mp-…` ids. */
export const glAtoms = samples(5000, 41, 2.4, 0.7).map(v => Math.max(1, Math.round(Math.exp(v))))
export const glVoxels = samples(5000, 43, 60, 25).map((v, i) => Math.max(8, Math.round(v + 12 * Math.log(glAtoms[i]))) ** 3)
export const glIds = glAtoms.map((_, i) => `mp-${1000 + i * 7}`)

const x10 = range(10, i => i + 1)
/** apvd's error plot: training steps (from 1, for a log x), log-spaced. */
const logSteps = [...new Set(range(40, i => Math.round(10 ** (3 * i / 39))))]
const MONTH_MS = 30 * 86_400_000

const lines3 = (extra: Partial<Trace>[] = [{}, {}, {}], names = ['Alpha', 'Beta', 'Gamma']): Trace[] => extra.map((e, i) => ({
  type: 'scatter', mode: 'lines', name: names[i], x: x10, y: x10.map(v => v * (1 + i / 2) + i), ...e,
} as Trace))
/** pltly demo (`demo/src/main.tsx` `baseLayout`) shape: short plot, horizontal legend below. */
const DEMO_LAYOUT: Layout = { width: W, height: 220, margin: { l: 36, r: 16, t: 8, b: 28 }, legend: { orientation: 'h', y: -0.2 } }
const withLegend = (layout: Layout = {}): Layout => ({ width: W, height: H, margin: MARGIN, ...layout })

const yearLines = (n = 26): Trace[] => range(n, i => ({ type: 'scatter', mode: 'lines', name: `${2001 + i}`, x: x10, y: x10.map(v => v + i) }))

/** tomat's joint histogram: true vs predicted density, `bins` × `bins` counts of correlated samples (rows along y). */
export function jointHist(bins: number, n = 4000, lo = 0, hi = 60) {
  const xs = samples(n, 51, 30, 9)
  const noise = samples(n, 53, 0, 4)
  const w = (hi - lo) / bins
  const counts = range(bins, () => range(bins, () => 0))
  xs.forEach((x, i) => {
    const y = 0.9 * x + 3 + noise[i]
    const bx = Math.floor((x - lo) / w)
    const by = Math.floor((y - lo) / w)
    if (bx >= 0 && bx < bins && by >= 0 && by < bins) counts[by][bx]++
  })
  return { counts, centers: range(bins, i => lo + (i + 0.5) * w), lo, hi }
}

/** tomat's light-mode scale: white for empty cells, then blue → orange → red. */
export const TOMAT_SCALE: [number, string][] = [[0, '#ffffff'], [0.001, '#bbdefb'], [0.25, '#42a5f5'], [0.55, '#ffa726'], [1, '#d32f2f']]

/** A small field of values either side of zero. */
const field = (rows: number, cols: number, seed: number) => {
  const w = walk(rows * cols, seed, 12, 0)
  return range(rows, r => range(cols, c => w[r * cols + c]))
}

function heatmapConfigs(): SvgConfig[] {
  const jh = jointHist(24)
  const maxCount = Math.max(...jh.counts.flat())
  const logZ = jh.counts.map(row => row.map(v => v > 0 ? Math.log10(v + 1) : 0))
  const tickCounts = [0, 1, ...range(6, p => 10 ** (p + 1)).filter(v => v <= maxCount)]
  const tomat = (colorbar: object): Trace => ({
    type: 'heatmap',
    x: jh.centers,
    y: jh.centers,
    z: logZ,
    colorscale: TOMAT_SCALE,
    zauto: false,
    zmin: 0,
    zmax: Math.log10(maxCount + 1),
    zsmooth: false,
    customdata: jh.counts,
    hovertemplate: 'true=%{x:.3g}<br>pred=%{y:.3g}<br>count=%{customdata:,.0f}<extra></extra>',
    colorbar: {
      title: { text: 'count', font: { color: '#222' } },
      tickfont: { color: '#222' },
      thickness: 12,
      tickvals: tickCounts.map(n => Math.log10(n + 1)),
      ticktext: tickCounts.map(n => n >= 1000 ? `${n / 1000}k` : String(n)),
      ...colorbar,
    },
  })
  const tomatLayout: Layout = {
    width: 560,
    height: 480,
    margin: { t: 30, r: 80, b: 60, l: 80 },
    showlegend: false,
    font: { color: '#222' },
    xaxis: { range: [jh.lo, jh.hi], title: { text: 'true (e/Å³)' }, gridcolor: '#e0e0e0', zeroline: false },
    yaxis: { range: [jh.lo, jh.hi], title: { text: 'pred (e/Å³)' }, gridcolor: '#e0e0e0', zeroline: false },
    shapes: [{ type: 'line', xref: 'x', yref: 'y', x0: jh.lo, x1: jh.hi, y0: jh.lo, y1: jh.hi, line: { color: '#d32f2f', width: 1.2, dash: 'dash' } }],
  }
  const cats = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']
  const hours = ['6am', '9am', 'noon', '3pm', '6pm', '9pm']
  const busy = field(cats.length, hours.length, 61).map((row, r) => row.map((v, c) => (r + c) % 7 === 3 ? null : Math.round(v * 10) / 10))
  return [
    {
      name: 'heatmap: joint histogram, log counts (tomat JointHistPlot)',
      note: "`log10(count + 1)` on a custom scale (`zauto: false`), cells as bins around `x` / `y` centers; the colorbar 12px thick, its ticks at counts (`tickvals` / `ticktext`), titled; a dashed diagonal over it",
      data: [tomat({ len: 0.9, x: 1.02, y: 0.5 })],
      layout: tomatLayout,
    },
    {
      name: "heatmap: colorbar where tomat's marginals put it",
      note: '`len: 0.7`, `x: 1.12`, `y: 0.39` (beside the right-hand marginal in tomat): pushes the right margin, and the bar sits low',
      data: [tomat({ len: 0.7, x: 1.12, y: 0.39 })],
      layout: tomatLayout,
    },
    {
      name: 'heatmap: default scale and colorbar, auto range',
      note: "no `x` / `y`: cells at indices (`x0` / `dx` defaults); `'RdBu'`, the values' extent; the default colorbar (30px, the plot's height)",
      data: [{ type: 'heatmap', z: field(8, 12, 7) }],
      layout: base(),
    },
    {
      name: 'heatmap: categories, gaps, missing cells, `zmid`',
      note: "category axes from `x` / `y`; `xgap` / `ygap` 3px; empty cells left blank; `zmid: 0` centers `'Viridis'` (reversed); `x0`-less, so bins around each category",
      data: [{ type: 'heatmap', x: hours, y: cats, z: busy, xgap: 3, ygap: 3, zmid: 0, colorscale: 'Viridis', reversescale: true, hoverongaps: false }],
      layout: base(),
    },
    {
      name: 'heatmap: `x0` / `dx`, `zsmooth: fast`, colorbar options',
      note: "cells from `x0: 1990, dx: 5` and `y0` / `dy`; `zmin` alone is ignored (`zauto` stays on); colorbar: a fraction of the plot thick, `lenmode: 'pixels'`, anchored right of `x: 1.2` and at the top, outside ticks, outline 2, border, background, bottom title, `%` labels",
      data: [{
        type: 'heatmap', z: field(10, 7, 19).map(r => r.map(v => v / 50)), x0: 1990, dx: 5, y0: 0.5, dy: 0.25, zmin: 0, zsmooth: 'fast', colorscale: 'YlGnBu',
        colorbar: {
          thicknessmode: 'fraction', thickness: 0.05, lenmode: 'pixels', len: 200, x: 1.2, xanchor: 'right', y: 1, yanchor: 'top',
          ticks: 'outside', ticklen: 4, tickcolor: '#888', outlinewidth: 2, outlinecolor: '#333', borderwidth: 1, bordercolor: '#999', bgcolor: '#f4f4f4',
          tickformat: '.0%', title: { text: 'share<br>of runs', side: 'bottom' },
        },
      }],
      layout: base({ margin: { l: 60, r: 120, t: 20, b: 50 } }),
    },
    {
      name: 'heatmap on log axes, under a line',
      note: 'bins between log-spaced centers, on log x and y; a scatter drawn over the heatmap; `showscale: false`',
      data: [
        { type: 'heatmap', x: [1, 2, 5, 10, 20, 50, 100], y: [1, 3, 10, 30, 100], z: field(5, 7, 23), colorscale: 'Hot', showscale: false },
        { type: 'scatter', mode: 'lines+markers', x: [1, 3, 10, 30, 100], y: [2, 4, 9, 30, 60], line: { color: '#1f77b4', width: 3 } },
      ],
      layout: base({ xaxis: { type: 'log' }, yaxis: { type: 'log' } }),
    },
    {
      name: 'two heatmaps, two colorbars; opacity, transpose',
      note: "two traces side by side (`x0`), each with its scale's colorbar (the second at `x: 1.25`); the second `transpose`d at `opacity: 0.6` over a `plot_bgcolor`",
      data: [
        { type: 'heatmap', z: field(6, 6, 29), colorscale: 'Blues', colorbar: { title: { text: 'A' } } },
        { type: 'heatmap', z: field(6, 6, 37), x0: 7, transpose: true, colorscale: 'Reds', opacity: 0.6, colorbar: { x: 1.25, title: { text: 'B' } } },
      ],
      layout: base({ plot_bgcolor: '#eef', margin: { l: 60, r: 20, t: 20, b: 50 } }),
    },
  ]
}

function legendConfigs(): SvgConfig[] {
  return [
    {
      name: 'legend vertical default (pushes right margin)',
      note: 'default legend (≥2 traces): right of the plot at x=1.02, pushes the 20px right margin',
      data: lines3(),
      layout: withLegend(),
    },
    {
      name: 'legend vertical default margins',
      note: 'plotly default 80px margins: the push fits, plot area unchanged',
      data: lines3(),
      layout: { width: W, height: H },
    },
    {
      name: 'legend horizontal below (pltly demo)',
      note: '`{ orientation: h, y: -0.2 }` on the demo short layout: pushes the bottom margin',
      data: lines3(),
      layout: DEMO_LAYOUT,
    },
    {
      name: 'legend horizontal wrapping',
      note: 'too wide for one row: fixed-width slots (widest item), wrapped rows',
      data: range(9, i => ({ type: 'scatter', mode: 'lines', name: `series number ${i + 1}`, x: x10, y: x10.map(v => v + i) } as Trace)),
      layout: { ...DEMO_LAYOUT, height: 300 },
    },
    {
      name: 'legend scrolls (26 entries)',
      note: 'taller than the plot: cut off at its height, with a scrollbar (wheel, drag, or swipe)',
      data: yearLines(),
      layout: withLegend({ legend: { bordercolor: '#999', borderwidth: 2 } }),
    },
    {
      name: 'legend maxheight, past the bottom (crashes YTD)',
      note: '`maxheight: 2000`: no scrolling, every entry drawn, below the figure if need be',
      data: yearLines(),
      layout: withLegend({ margin: { t: 0, b: 40, l: 35, r: 5 }, legend: { maxheight: 2000, traceorder: 'normal', orientation: 'v', x: 1.02, xanchor: 'left', y: 1, yanchor: 'top' } }),
    },
    {
      name: 'legend maxheight 0.4, from the bottom',
      note: "a share of the plot's height; `yanchor: 'bottom'`",
      data: yearLines(),
      layout: withLegend({ legend: { maxheight: 0.4, y: 0, yanchor: 'bottom' } }),
    },
    {
      name: 'legend horizontal scrolls',
      note: "below the plot: cut off at half the figure's height, which the bottom margin makes room for",
      data: yearLines(60),
      layout: { ...DEMO_LAYOUT, height: 300 },
    },
    {
      name: 'legend traceorder reversed + legendrank',
      note: 'explicit `reversed`, with a `legendrank` pulling one entry first (then reversed to last)',
      data: lines3([{}, { legendrank: 1 }, {}]),
      layout: withLegend({ legend: { traceorder: 'reversed' } }),
    },
    {
      name: 'legend legendrank',
      note: 'ranks reorder entries; ties keep data order',
      data: lines3([{ legendrank: 3 }, { legendrank: 2 }, { legendrank: 3 }]),
      layout: withLegend(),
    },
    {
      name: 'legend stacked bars (default reversed)',
      note: '`barmode: stack` makes the default traceorder `reversed` (top of stack first)',
      data: [
        { type: 'bar', name: 'Cars', x: [1, 2, 3], y: [3, 4, 5] },
        { type: 'bar', name: 'Trucks', x: [1, 2, 3], y: [2, 1, 3] },
        { type: 'bar', name: 'Bikes', x: [1, 2, 3], y: [1, 2, 1] },
      ],
      layout: withLegend({ barmode: 'stack' }),
    },
    {
      name: 'legend grouped shadows vertical (shadow-fade)',
      note: 'legendgroups → default `grouped`: one entry per showlegend trace, groups 10px apart; showlegend:false shadows get none',
      data: [
        { type: 'scatter', mode: 'lines', name: 'B-old1', x: x10, y: x10.map(v => v * 1.5 - 2), line: { width: 2, color: '#ff7f0e' }, legendgroup: 'B', showlegend: false },
        { type: 'scatter', mode: 'lines', name: 'B-old2', x: x10, y: x10.map(v => v * 1.5 - 1), line: { width: 2, color: '#ff7f0e' }, legendgroup: 'B', showlegend: false },
        { type: 'scatter', mode: 'lines', name: 'B', x: x10, y: x10.map(v => v * 1.5), line: { width: 2, color: '#ff7f0e' }, legendgroup: 'B', showlegend: true },
        { type: 'scatter', mode: 'lines', name: 'C', x: x10, y: x10.map(v => v * 0.5 + 2), line: { width: 2, color: '#2ca02c' }, legendgroup: 'C', showlegend: true },
      ],
      layout: withLegend(),
    },
    {
      name: 'legend grouped horizontal (shadow-multi)',
      note: 'horizontal + grouped: each group is a column; one group with two visible members',
      data: [
        { type: 'scatter', mode: 'lines', name: 'TL', x: x10, y: x10.map(v => v * 1.5), line: { width: 2, color: '#d62728' }, legendgroup: 'losses', showlegend: true },
        { type: 'scatter', mode: 'lines', name: 'VL', x: x10, y: x10.map(v => v * 1.5 + 4), line: { width: 2, color: '#ff7f0e' }, legendgroup: 'losses', showlegend: true },
        { type: 'scatter', mode: 'lines', name: 'TL-old', x: x10, y: x10.map(v => v * 1.5 - 3), line: { width: 2, color: '#d62728' }, legendgroup: 'losses', showlegend: false },
        { type: 'scatter', mode: 'lines', name: 'Other', x: x10, y: x10.map(v => v + 1), line: { width: 2, color: '#1f77b4' }, legendgroup: 'other' },
      ],
      layout: { ...DEMO_LAYOUT, height: 300 },
    },
    {
      name: 'legend legendonly dimmed',
      note: '`visible: legendonly` entries are drawn at half opacity (and keep their color slot)',
      data: lines3([{}, { visible: 'legendonly' }, {}]),
      layout: withLegend(),
    },
    {
      name: 'legend symbols: markers, lines+markers, dash, bars',
      note: 'marker-only (size bounded to 16), line+marker, dashed line (width bounded to 10), outlined bar with per-bar colors',
      data: [
        { type: 'scatter', mode: 'markers', name: 'markers', x: x10, y: x10, marker: { size: 24, color: '#9467bd' } },
        { type: 'scatter', mode: 'lines+markers', name: 'lines+markers', x: x10, y: x10.map(v => v + 3), marker: { size: 5 } },
        { type: 'scatter', mode: 'lines', name: 'thick dash', x: x10, y: x10.map(v => v + 6), line: { width: 12, dash: 'dash' } },
        { type: 'bar', name: 'bars', x: x10, y: x10.map(v => v / 2), marker: { color: x10.map(v => v % 2 ? '#17becf' : '#bcbd22'), line: { width: 8, color: '#333' } } },
      ],
      layout: withLegend(),
    },
    {
      name: 'legend itemwidth (wide slots)',
      note: '`itemwidth: 50`: lines and fills span the slot, markers and bar squares sit at its center, text 10px past it; vertical and horizontal',
      data: [
        { type: 'scatter', mode: 'lines', name: 'line', x: x10, y: x10, fill: 'tozeroy' },
        { type: 'scatter', mode: 'markers', name: 'markers', x: x10, y: x10.map(v => v + 3), marker: { size: 10 } },
        { type: 'bar', name: 'bars', x: x10, y: x10.map(v => v / 2) },
      ],
      layout: withLegend({ legend: { itemwidth: 50 } }),
    },
    {
      name: 'legend itemwidth, horizontal',
      note: '`itemwidth: 44` in a wrapped horizontal legend: wider items, so fewer per row',
      data: yearLines(12),
      layout: withLegend({ legend: { orientation: 'h', itemwidth: 44 } }),
    },
    {
      name: 'legend container-referenced, at the bottom',
      note: "`xref` / `yref: 'container'`, `x: 0.5` centered, `y: 0` bottom-anchored: placed on the figure, it reserves the bottom margin (plotly `expandMargin`) instead of pushing",
      data: yearLines(12),
      layout: withLegend({ legend: { orientation: 'h', xref: 'container', yref: 'container', x: 0.5, xanchor: 'center', y: 0, yanchor: 'bottom' } }),
    },
    {
      name: 'legend paper x, container y',
      note: "`x: 0` at the plot's left (paper), `yref: 'container'` `y: 0.02` from the figure's bottom: it reserves the bottom margin. (Container x with paper y below the plot is unstable in plotly: each redraw reserves more)",
      data: yearLines(8),
      layout: withLegend({ legend: { orientation: 'h', x: 0, yref: 'container', y: 0.02, yanchor: 'bottom' } }),
    },
    {
      name: 'legend container-referenced, vertical, right',
      note: "`xref` / `yref: 'container'`, `x: 1` right-anchored, `y: 0.5`: a vertical legend reserves the right margin",
      data: lines3(),
      layout: withLegend({ legend: { xref: 'container', yref: 'container', x: 1, xanchor: 'right', y: 0.5, yanchor: 'middle' } }),
    },
    {
      name: 'legend styled (font, bg, border)',
      note: 'legend font size/color, `bgcolor`, `bordercolor` + `borderwidth`',
      data: lines3(),
      layout: withLegend({ legend: { font: { size: 15, color: '#224488' }, bgcolor: '#f4f4e8', bordercolor: '#888', borderwidth: 2 } }),
    },
    {
      name: 'legend inside plot (top-left)',
      note: 'x/y inside the plot area with explicit anchors; pushes (autoexpand) but nothing needs to grow',
      data: lines3(),
      layout: withLegend({ legend: { x: 0.02, y: 0.98, xanchor: 'left', yanchor: 'top', bgcolor: 'rgba(255,255,255,0.7)' } }),
    },
    {
      name: 'legend right-anchored at x=1, middle',
      note: '`xanchor: right` at x=1 (inside the right edge), `yanchor: middle` at y=0.5',
      data: lines3(),
      layout: withLegend({ legend: { x: 1, xanchor: 'right', y: 0.5, yanchor: 'middle' } }),
    },
    {
      name: 'legend horizontal top centered',
      note: '`x: 0.5, xanchor: center, y: 1.02, yanchor: bottom`: pushes the top margin',
      data: lines3(),
      layout: withLegend({ legend: { orientation: 'h', x: 0.5, xanchor: 'center', y: 1.02, yanchor: 'bottom' } }),
    },
    {
      name: 'legend entrywidth',
      note: 'horizontal with a fixed `entrywidth: 90` (px)',
      data: lines3(),
      layout: { ...DEMO_LAYOUT, legend: { orientation: 'h', y: -0.2, entrywidth: 90 } },
    },
    {
      name: 'legend entrywidth fraction',
      note: '`entrywidthmode: fraction`, `entrywidth: 0.3` of the max legend width',
      data: lines3(),
      layout: { ...DEMO_LAYOUT, legend: { orientation: 'h', y: -0.2, entrywidth: 0.3, entrywidthmode: 'fraction' } },
    },
    {
      name: 'legend multi-line names + unnamed trace',
      note: '`<br>` in a name (row height grows, text shifts up); the unnamed trace shows `trace 2`',
      data: lines3([{}, {}, { name: undefined }], ['Alpha', 'Beta<br>(two lines)', '']),
      layout: withLegend(),
    },
    {
      name: 'legend single trace showlegend:true',
      note: 'an explicit `showlegend: true` on the only trace shows the legend',
      data: [{ type: 'scatter', mode: 'lines', name: 'Only', x: x10, y: x10, showlegend: true }],
      layout: withLegend(),
    },
    {
      name: 'legend trace opacity (faded)',
      note: 'trace `opacity` fades marks and the legend symbol (what the fade interaction sets)',
      data: lines3([{ opacity: 0.3 }, {}, { opacity: 0.3 }]),
      layout: withLegend(),
    },
  ]
}


const FRUITS = ['Apples', 'Bananas', 'Cherries', 'Dates', 'Elderberries', 'Figs']
const LONG_NAMES = ['Union City', 'West New York', 'Mountain Lakes', 'West Windsor Township', 'Lower Alloways Creek Township', 'Hoboken', 'Upper Saddle River', 'Englewood Cliffs']
const letters = (n: number) => range(n, i => `C${String(i + 1).padStart(2, '0')}`)
const catBars = (cats: string[], n = 2): SvgConfig['data'] => range(n, k => ({
  type: 'bar', name: `T${k}`, x: cats, y: cats.map((_, i) => ((i * 7 + k * 3) % 9) + 2),
} as Trace))

/** Category axes, tick angles, automargin, titles (slice 4). */
function categoryConfigs(): SvgConfig[] {
  return [
    {
      name: 'category lines+markers (autotype)',
      note: 'string x autotypes to category: ticks on every category, gridlines, `[0, n−1]` + marker padding',
      data: [{ type: 'scatter', mode: 'lines+markers', x: FRUITS, y: [3, 5, 2, 6, 4, 7] }],
      layout: base(),
    },
    {
      name: 'category bars grouped',
      note: 'two bar traces grouped on category x; `[−0.5, n−0.5]` range',
      data: catBars(FRUITS),
      layout: base({ barmode: 'group' }),
    },
    {
      name: 'category order across traces',
      note: 'explicit `type: category`; trace 2 adds new categories after trace 1\'s (first-seen order), and repeats one',
      data: [
        { type: 'bar', x: ['B', 'A', 'C'], y: [3, 4, 2] },
        { type: 'bar', x: ['D', 'A', 'E'], y: [1, 2, 3] },
      ],
      layout: base({ barmode: 'stack', xaxis: { type: 'category' } }),
    },
    {
      name: 'category numeric-string categories',
      note: '`type: category` with numeric strings: categories are the strings, in trace order',
      data: [{ type: 'bar', x: ['10', '2', '33', '4'], y: [1, 3, 2, 4] }],
      layout: base({ xaxis: { type: 'category' } }),
    },
    {
      name: 'category horizontal bars stacked',
      note: 'y categories (orientation h), stacked; y labels at each category',
      data: [
        { type: 'bar', orientation: 'h', y: FRUITS, x: [3, 5, 2, 6, 4, 7] },
        { type: 'bar', orientation: 'h', y: FRUITS, x: [2, 1, 3, 1, 2, 1] },
      ],
      layout: base({ barmode: 'stack', margin: { ...MARGIN, l: 100 } }),
    },
    {
      name: 'category crowded (thinning), angle 0',
      note: '60 categories at 520px: `nt = 520 / bigFont(12)` → dtick 2 (every other label), no rotation',
      data: [{ type: 'bar', x: letters(60), y: range(60, i => (i % 7) + 1) }],
      layout: base({ xaxis: { tickangle: 0 } }),
    },
    {
      name: 'category crowded (thinning), auto angle',
      note: '140 categories: dtick 3; the thinned labels still overlap → auto-rotated',
      data: [{ type: 'bar', x: letters(140), y: range(140, i => (i % 5) + 1) }],
      layout: base(),
    },
    {
      name: 'tickangle -45 (category, long)',
      note: 'explicit −45°: end-anchored, rotated about (x, y − size/2); labels overflow the margin (category: `ticklabeloverflow: allow`)',
      data: catBars(LONG_NAMES, 1),
      layout: base({ xaxis: { tickangle: -45 } }),
    },
    {
      name: 'tickangle 90 (category)',
      note: 'explicit 90°: start-anchored, `ff = 0.5`, `xQ` shift',
      data: catBars(LONG_NAMES, 1),
      layout: base({ xaxis: { tickangle: 90 }, margin: { ...MARGIN, b: 180 } }),
    },
    {
      name: 'tickangle -90 (category)',
      note: 'explicit −90°: end-anchored, `ff = CAP_SHIFT`',
      data: catBars(LONG_NAMES, 1),
      layout: base({ xaxis: { tickangle: -90 }, margin: { ...MARGIN, b: 180 } }),
    },
    {
      name: 'tickangle 30 (category, multi-line)',
      note: 'explicit 30° with `<br>` labels (array ticktext)',
      data: [{ type: 'bar', x: FRUITS, y: [3, 5, 2, 6, 4, 7] }],
      layout: base({ xaxis: { tickangle: 30, tickvals: FRUITS, ticktext: FRUITS.map(f => `${f}<br>(fruit)`) }, margin: { ...MARGIN, b: 90 } }),
    },
    {
      name: 'tickangle 270 → -90 (linear)',
      note: 'angles are `modHalf`ed into (−180, 180]; linear x axis',
      data: [{ type: 'scatter', mode: 'lines', x: x10.map(v => v * 1000), y: x10 }],
      layout: base({ xaxis: { tickangle: 270 }, margin: { ...MARGIN, b: 70 } }),
    },
    {
      name: 'y tickangle -45',
      note: 'y labels rotated: end-anchored, `heightFn` for y',
      data: [{ type: 'bar', orientation: 'h', y: FRUITS, x: [3, 5, 2, 6, 4, 7] }],
      layout: base({ yaxis: { tickangle: -45 }, margin: { ...MARGIN, l: 100 } }),
    },
    {
      name: 'auto angle 30',
      note: 'labels overlap at 0°; tick spacing ≥ 1.25·size/tan(30°) → 30°',
      data: [{ type: 'bar', x: ['Alpha Centauri', 'Barnard Star', 'Wolf 359', 'Lalande 21185', 'Sirius Alpha', 'Luyten 726-8', 'Ross 154', 'Ross 248', 'Epsilon Eridani', 'Lacaille 9352', 'Ross 128', 'EZ Aquarii'], y: range(12, i => (i % 4) + 1) }],
      layout: base({ margin: { ...MARGIN, b: 80 } }),
    },
    {
      name: 'auto angle 90',
      note: 'tick spacing < 1.25·size/tan(30°) → 90° (start-anchored; the ±90° shifts don\'t apply to auto angles)',
      data: [{ type: 'bar', x: range(40, i => `Station ${i + 1}`), y: range(40, i => (i % 6) + 1) }],
      layout: base({ margin: { ...MARGIN, b: 90 } }),
    },
    {
      name: 'auto angle: no overlap stays 0',
      note: 'short labels with room: `autotickangles[0]` (0°)',
      data: [{ type: 'bar', x: ['A', 'B', 'C', 'D'], y: [1, 2, 3, 4] }],
      layout: base(),
    },
    {
      name: 'auto angle: custom autotickangles',
      note: '`autotickangles: [0, 45, 60]`',
      data: [{ type: 'bar', x: ['Alpha Centauri', 'Barnard Star', 'Wolf 359', 'Lalande 21185', 'Sirius Alpha', 'Luyten 726-8', 'Ross 154', 'Ross 248', 'Epsilon Eridani', 'Lacaille 9352', 'Ross 128', 'EZ Aquarii'], y: range(12, i => (i % 4) + 1) }],
      layout: base({ xaxis: { autotickangles: [0, 45, 60] }, margin: { ...MARGIN, b: 80 } }),
    },
    {
      name: 'linear x auto angle, labels past the figure edge hidden',
      note: 'non-category axes hide labels whose box leaves the figure (`ticklabeloverflow: hide past div`)',
      data: [{ type: 'scatter', mode: 'lines', x: [1234567, 9876543], y: [1, 2] }],
      layout: base({ margin: { ...MARGIN, l: 10, r: 4 }, xaxis: { tickformat: ',.3f', nticks: 12 } }),
    },
    {
      name: 'automargin x (auto-rotated long labels)',
      note: '`automargin`: the bottom margin grows to the rotated labels; the first label\'s overhang pushes the left margin',
      data: catBars(LONG_NAMES, 1),
      layout: base({ xaxis: { automargin: true } }),
    },
    {
      name: 'automargin x + axis title',
      note: 'push adds `approxTitleDepth`; the title is nudged below the labels',
      data: catBars(LONG_NAMES, 1),
      layout: base({ xaxis: { tickangle: -45, automargin: true, title: { text: 'Municipality' } } }),
    },
    {
      name: 'automargin x + two-line axis title',
      note: '`<br>` in the title: `approxTitleDepth` = size·lines·1.3',
      data: catBars(LONG_NAMES, 1),
      layout: base({ xaxis: { tickangle: 90, automargin: true, title: { text: 'Municipality<br>(NJ)' } } }),
    },
    {
      name: 'automargin x + auto angle 90',
      note: 'auto 90° labels + automargin: the redraw keeps 90° (plotly skips re-checking overlaps then)',
      data: [{ type: 'bar', x: range(40, i => `Station number ${i + 1}`), y: range(40, i => (i % 6) + 1) }],
      layout: base({ xaxis: { automargin: true } }),
    },
    {
      name: 'automargin y (long category labels)',
      note: 'horizontal bars: the left margin grows to the longest label + the y title',
      data: [{ type: 'bar', orientation: 'h', y: LONG_NAMES, x: range(8, i => i + 2) }],
      layout: base({ yaxis: { automargin: true, title: { text: 'Place' } } }),
    },
    {
      name: 'automargin + legend below (hhvs shape)',
      note: '−45° labels + automargin + horizontal centered legend at y −0.25: both push the bottom margin',
      data: catBars(LONG_NAMES, 3),
      layout: { width: W, height: 420, margin: { l: 60, r: 10, t: 40, b: 110 }, barmode: 'stack', xaxis: { tickangle: -45, automargin: true }, legend: { orientation: 'h', x: 0.5, xanchor: 'center', y: -0.25 } },
    },
    {
      name: 'automargin + legend right',
      note: 'automargin x with a vertical legend pushing the right margin',
      data: catBars(LONG_NAMES, 2),
      layout: { width: W, height: H, margin: MARGIN, xaxis: { automargin: true } },
    },
    {
      name: 'title default',
      note: '`layout.title` text: x 0.5 (container), y auto → the middle of the top margin, font 1.4× size',
      data: [{ type: 'scatter', mode: 'lines', x: x10, y: x10 }],
      layout: base({ title: { text: 'Default title position' }, margin: { ...MARGIN, t: 50 } }),
    },
    {
      name: 'title string + font',
      note: 'bare-string title, then font size/family/color',
      data: [{ type: 'scatter', mode: 'lines', x: x10, y: x10 }],
      layout: base({ title: { text: 'Styled title', font: { size: 20, family: 'Georgia, serif', color: '#c33' } }, margin: { ...MARGIN, t: 60 } }),
    },
    {
      name: 'title multi-line',
      note: '`<br>`: tspans with `dy` = i·1.3em',
      data: [{ type: 'scatter', mode: 'lines', x: x10, y: x10 }],
      layout: base({ title: { text: 'First line<br>second line' }, margin: { ...MARGIN, t: 70 } }),
    },
    {
      name: 'title left / paper / anchored',
      note: '`x: 0`, `xref: paper` (plot-area left), `y: 1`, `yanchor: bottom`, `pad.b`',
      data: [{ type: 'scatter', mode: 'lines', x: x10, y: x10 }],
      layout: base({ title: { text: 'Anchored title', x: 0, xref: 'paper', y: 1, yref: 'paper', yanchor: 'bottom', pad: { b: 6 } }, margin: { ...MARGIN, t: 50 } }),
    },
    {
      name: 'title top-right container',
      note: '`x: 0.98`, `y: 0.97` (auto anchors: end, top → `dy` 0.7em + `pad.t`), `pad.r`',
      data: [{ type: 'scatter', mode: 'lines', x: x10, y: x10 }],
      layout: base({ title: { text: 'Top right', x: 0.98, y: 0.97, pad: { t: 4, r: 8 } }, margin: { ...MARGIN, t: 50 } }),
    },
  ]
}

/** household-vehicles' chart, all three views (the layout `<Plot>` would hand plotly). */
function hhvsConfigs(): SvgConfig[] {
  return HHVS_VIEWS.map(view => ({
    name: `hhvs ${view}`,
    note: `household-vehicles Explorer, view \`${view}\`: 30 municipalities, −45° labels + automargin, title, ${view === 'pcap' ? 'y title, no legend' : 'stacked buckets, centered legend below'}`,
    data: hhvsData(view),
    layout: hhvsSceneLayout(view),
  }))
}

/** `layout.shapes`: lines and rects, in the shapes crashes, path and hbt use. */
function dualAxisConfigs(): SvgConfig[] {
  const years = range(14, i => 2008 + i)
  const deaths = [590, 584, 556, 627, 589, 542, 556, 562, 604, 624, 563, 558, 586, 697]
  const homicides = [376, 320, 371, 379, 388, 402, 349, 353, 372, 324, 286, 264, 303, 305]
  const population = years.map((_, i) => 8_711_090 + i * 41_230)
  const bar = (name: string, y: number[], color: string): Trace => ({ type: 'bar', name, x: years, y, marker: { color } })
  const line = (name: string, y: number[], extra: object = {}): Trace => ({ type: 'scatter', mode: 'lines', name, x: years, y, yaxis: 'y2', ...extra })
  const right = { overlaying: 'y', side: 'right' } as const
  const spikes = { showspikes: true, spikemode: 'across+marker' } as const
  return [
    {
      name: 'yaxis2: population line (crashes FatalitiesPerYear)',
      note: "stacked bars on `y`, dotted line on a right `yaxis2` (`~s`, from zero, no grid, automargin, colored title)",
      data: [bar('Drivers', deaths, '#EF553B'), bar('Pedestrians', homicides, '#636EFA'), line('Population', population, { line: { color: '#888', width: 2, dash: 'dot' } })],
      layout: base({
        barmode: 'stack',
        margin: { l: 0, r: 0, t: 10, b: 40 },
        xaxis: { tickangle: -45, automargin: true },
        yaxis: { automargin: true, rangemode: 'tozero' },
        yaxis2: { ...right, showgrid: false, tickfont: { color: '#888' }, tickformat: '~s', rangemode: 'tozero', title: { text: 'population', font: { color: '#888' } }, automargin: true },
      }),
    },
    {
      name: "yaxis2: `tickmode: 'sync'` (crashes FatalitiesPerYear)",
      note: "the population line's axis puts its ticks where the bars' are, labeled with its values there (2.65M, …), and draws no grid",
      data: [bar('Drivers', deaths, '#EF553B'), bar('Pedestrians', homicides, '#636EFA'), line('Population', population, { line: { color: '#888', width: 2, dash: 'dot' } })],
      layout: base({
        barmode: 'stack',
        xaxis: { tickangle: -45, automargin: true },
        yaxis: { automargin: true, rangemode: 'tozero' },
        yaxis2: { ...right, tickmode: 'sync', tickformat: '~s', rangemode: 'tozero', automargin: true },
      }),
    },
    {
      name: 'yaxis2: ratio (crashes Homicides)',
      note: 'grouped bars; `title.standoff` 10 / 5, `xaxis.domain: [0, 0.94]`, automargin from zero margins, explicit aligned ranges',
      data: [bar('Car crash deaths', deaths, '#EF553B'), bar('Homicides', homicides, '#7f7fb0'), line('Ratio', deaths.map((d, i) => d / homicides[i]), { line: { color: '#333', width: 5 } })],
      layout: base({
        margin: { t: 0, b: 40, l: 0, r: 0 },
        xaxis: { automargin: true, tickangle: -45, tickmode: 'array', tickvals: years, ticktext: years.map(y => `'${String(y).slice(2)}`), domain: [0, 0.94] },
        yaxis: { automargin: true, range: [0, 800], dtick: 200, title: { text: 'Deaths', standoff: 10 } },
        yaxis2: { ...right, automargin: true, range: [0, 4], dtick: 1, title: { text: 'Ratio', standoff: 5 } },
      }),
    },
    {
      name: 'yaxis2 hidden (crashes Homicides, no ratios)',
      note: "`visible: false`: no labels, title or margin for the right axis; the bars' axis keeps its gridlines",
      data: [bar('Car crash deaths', deaths, '#EF553B'), bar('Homicides', homicides, '#7f7fb0'), line('Ratio', deaths.map(() => null as unknown as number), { line: { color: '#333', width: 5 } })],
      layout: base({
        margin: { t: 0, b: 40, l: 0, r: 0 },
        xaxis: { automargin: true, tickangle: -45, tickmode: 'array', tickvals: years, ticktext: years.map(y => `'${String(y).slice(2)}`), domain: [0, 0.94] },
        yaxis: { automargin: true, range: [0, 800], dtick: 200, title: { text: 'Deaths', standoff: 10 } },
        yaxis2: { ...right, visible: false, automargin: true, range: [0, 4], dtick: 1, gridcolor: '#ccc', title: { text: 'Ratio', standoff: 5 } },
      }),
    },
    {
      name: 'yaxis2: defaults, both zero lines',
      note: 'autorange on each axis, gridlines of both, negative values on `y2`, default-length title',
      data: [
        { type: 'scatter', mode: 'lines+markers', x: range(9, i => i), y: [3, 4, 2, 5, 6, 4, 7, 5, 8] },
        { type: 'scatter', mode: 'lines+markers', x: range(9, i => i), y: [-20, -5, 10, 35, 20, 5, -15, 30, 55], yaxis: 'y2' },
      ],
      layout: base({ margin: { ...MARGIN, r: 80 }, yaxis: { title: { text: 'Left' } }, yaxis2: { ...right, title: { text: 'Right' } } }),
    },
    {
      name: 'yaxis2: nothing on yaxis',
      note: "with every trace on `y2`, plotly doesn't draw `yaxis` at all",
      data: [{ type: 'bar', x: range(6, i => i), y: [2, 5, 3, 6, 4, 7], yaxis: 'y2' }, { type: 'scatter', mode: 'lines', x: range(6, i => i), y: [1, 2, 3, 4, 5, 6], yaxis: 'y2' }],
      layout: base({ margin: { ...MARGIN, r: 60 }, yaxis: { title: { text: 'Unused' }, automargin: true, showline: true }, yaxis2: { ...right, title: { text: 'Used' } } }),
    },
    {
      name: 'yaxis2: bars on both axes',
      note: 'each pair of axes groups its own bars, so they overlap at full width; a line from `y` under `y2` bars',
      data: [
        { type: 'bar', x: range(5, i => i), y: [5, 7, 4, 8, 6] },
        { type: 'bar', x: range(5, i => i), y: [3, 4, 6, 5, 7] },
        { type: 'bar', x: range(5, i => i), y: [120, 80, 100, 60, 140], yaxis: 'y2', opacity: 0.5 },
        { type: 'scatter', mode: 'lines+markers', x: range(5, i => i), y: [4, 6, 5, 7, 6] },
      ],
      layout: base({ margin: { ...MARGIN, r: 50 }, barmode: 'group', yaxis2: { ...right, showgrid: false } }),
    },
    {
      name: 'yaxis2: zorder across axes',
      note: "a `zorder` on a `y` line puts it above `y2`'s bars",
      data: [
        { type: 'scatter', mode: 'lines', x: range(5, i => i), y: [4, 6, 5, 7, 6], line: { width: 5 }, zorder: 1 },
        { type: 'bar', x: range(5, i => i), y: [5, 7, 4, 8, 6] },
        { type: 'bar', x: range(5, i => i), y: [120, 80, 100, 60, 140], yaxis: 'y2' },
      ],
      layout: base({ margin: { ...MARGIN, r: 50 }, yaxis2: { ...right } }),
    },
    {
      name: 'yaxis2: stacked bars on both axes',
      note: "`barmode: 'relative'` stacks each axis on its own; opposite signs, autoranged",
      data: [
        { type: 'bar', x: range(4, i => i), y: [5, 7, 4, 8] },
        { type: 'bar', x: range(4, i => i), y: [2, 3, 2, 4] },
        { type: 'bar', x: range(4, i => i), y: [-30, -20, -45, -10], yaxis: 'y2' },
        { type: 'bar', x: range(4, i => i), y: [-12, -8, -5, -20], yaxis: 'y2' },
      ],
      layout: base({ margin: { ...MARGIN, r: 50 }, barmode: 'relative', yaxis2: { ...right, showgrid: false } }),
    },
    {
      name: 'yaxis2: lines, ticks, two-line titles',
      note: 'axis lines and outside ticks on both sides; the x line reaches over both; `<br>` titles',
      data: [bar('a', deaths, '#EF553B'), line('b', population)],
      layout: base({
        margin: { l: 90, r: 110, t: 20, b: 60 },
        xaxis: { showline: true, linewidth: 2, linecolor: '#333', ticks: 'outside', title: { text: 'Year', standoff: 15 } },
        yaxis: { showline: true, linewidth: 3, linecolor: '#a33', ticks: 'outside', title: { text: 'Deaths<br>per year', standoff: 6 } },
        yaxis2: { ...right, showline: true, linewidth: 4, linecolor: '#33a', ticks: 'outside', ticklen: 8, tickcolor: '#33a', title: { text: 'People<br>in millions', standoff: 6 } },
      }),
    },
    {
      name: 'yaxis2: turned labels and titles, automargin',
      note: "`tickangle: 90` left, `-90` right; titles with and without `standoff` pushing the margins",
      data: [bar('a', deaths, '#EF553B'), line('b', population)],
      layout: base({
        margin: { l: 0, r: 0, t: 10, b: 30 },
        yaxis: { automargin: true, tickangle: 90, title: { text: 'Deaths' } },
        yaxis2: { ...right, automargin: true, tickangle: -90, title: { text: 'People<br>(all)', standoff: 12 } },
      }),
    },
    {
      name: 'yaxis2: slanted right labels',
      note: '`tickangle: 45` right, `-45` left',
      data: [bar('a', deaths, '#EF553B'), line('b', population)],
      layout: base({ margin: { l: 0, r: 0, t: 30, b: 30 }, yaxis: { automargin: true, tickangle: -45 }, yaxis2: { ...right, automargin: true, tickangle: 45, tickformat: ',.0f', title: { text: 'People' } } }),
    },
    {
      name: 'yaxis2: sides swapped',
      note: '`yaxis` on the right, `yaxis2` on the left',
      data: [bar('a', deaths, '#EF553B'), line('b', population)],
      layout: base({ yaxis: { side: 'right' }, yaxis2: { overlaying: 'y', side: 'left', tickformat: '.2s' }, margin: { l: 60, r: 60, t: 20, b: 50 } }),
    },
    {
      name: 'yaxis2: shapes and annotations on it (crashes Portal)',
      note: "a 100% line and a label placed by `yref: 'y2'`; they widen `y2`'s autorange",
      data: [bar('a', deaths, '#EF553B'), line('share', years.map((_, i) => 0.4 + (i * 7 % 5) * 0.1), { mode: 'lines+markers' })],
      layout: base({
        margin: { ...MARGIN, r: 60 },
        yaxis2: { ...right, tickformat: '.0%', rangemode: 'tozero', showgrid: false, zeroline: false },
        shapes: [{ type: 'line', xref: 'paper', x0: 0, x1: 1, yref: 'y2', y0: 1, y1: 1, line: { dash: 'dot', width: 1, color: '#888' } }],
        annotations: [
          { x: 2010, yref: 'y2', y: 1.05, text: '100%', showarrow: false },
          { x: 2014, yref: 'y2', y: 0.7, ayref: 'y2', ay: 0.2, ax: 0, text: 'here', showarrow: true, arrowhead: 0 },
        ],
      }),
    },
    {
      name: 'yaxis2: hidden trace on it',
      note: "`visible: 'legendonly'`: the axis is still drawn, with a default range",
      data: [bar('a', deaths, '#EF553B'), line('b', population, { visible: 'legendonly' })],
      layout: base({ margin: { ...MARGIN, r: 60 }, yaxis2: { ...right, title: { text: 'People' }, ...spikes } }),
    },
    {
      name: 'yaxis2: categories, own per axis',
      note: "horizontal bars on `y`, a category scatter on `y2`: each axis lists its own traces' names",
      data: [
        { type: 'bar', orientation: 'h', x: [3, 5, 2], y: ['ape', 'bee', 'cat'] },
        { type: 'scatter', mode: 'markers', x: [1, 2, 4], y: ['dog', 'eel', 'ape'], yaxis: 'y2' },
      ],
      layout: base({ margin: { ...MARGIN, r: 60 }, yaxis2: { ...right } }),
    },
    {
      name: 'yaxis2: stacked, a band above (hbt Crowding)',
      note: "`yaxis2` without `overlaying`: a panel of its own over `domain` [0.6, 1], on the left, with its own background, clip and gridlines, and `x`'s gridlines; each line on both axes, clipped to each panel; a zigzag tear in the gap",
      ...crowding(),
      layout: base(crowding().layout),
    },
    ...([[Infinity, -Infinity], [0, -Infinity]] as const).map(range => ({
      name: `invalid range [${range.join(', ')}] autoranges (hbt Crowding, no series matching)`,
      note: "a `range` that isn't two finite values autoranges, as plotly's `getAutorangeDflt` makes it",
      data: [{ type: 'scatter', mode: 'lines+markers', x: [2010, 2012, 2014], y: [3, 9, 6] }] as Trace[],
      layout: base({ yaxis: { range: [...range] } }),
    })),
    ...([5, 2] as const).map(t => ({
      name: `a tick label on the top edge, ${t}px from the paper's (hbt Unified)`,
      note: "`margin.t` small enough that the top label nears the paper's edge: plotly hides one reaching past it (`ticklabeloverflow: 'hide past div'`)",
      data: [{ type: 'scatter', mode: 'lines', x: [2015, 2023], y: [0.1, 0.3] }] as Trace[],
      layout: base({ margin: { ...MARGIN, t }, yaxis: { range: [0, 0.4], tickformat: ',.0%' } }),
    })),
    {
      name: 'yaxis2: stacked below, with lines, ticks and shapes',
      note: "`x` anchored to `y` (its line and ticks under `y`'s panel, above the gap); `y2` on the right below; `showline` and outside ticks on each; zerolines in each panel; a rect on `y2` (clipped to its panel, plotly `xy2`) and a line across the paper at a `y2` value (clip `y2`)",
      data: [
        { type: 'scatter', mode: 'lines', x: range(9, i => i - 2), y: [3, 5, 4, 6, 5, 7, 6, 8, 7] },
        { type: 'bar', x: range(9, i => i - 2), y: [-3, 2, -1, 4, 3, -2, 5, 1, -4], yaxis: 'y2' },
      ],
      layout: base({
        margin: { ...MARGIN, r: 60 },
        xaxis: { showline: true, ticks: 'outside', title: { text: 'Step' } },
        yaxis: { domain: [0.45, 1], showline: true, ticks: 'outside', rangemode: 'tozero' },
        yaxis2: { domain: [0, 0.3], showline: true, ticks: 'outside', side: 'right', title: { text: 'Delta' } },
        shapes: [
          { yref: 'y2', x0: 1, x1: 3, y0: -6, y1: 2, fillcolor: 'rgba(200, 0, 0, 0.2)', line: { width: 1 } },
          { type: 'line', xref: 'paper', yref: 'y2', x0: -0.1, x1: 1.1, y0: 3, y1: 3, line: { width: 2, dash: 'dot' } },
        ],
      }),
    },
    {
      name: 'domain: both axes',
      note: "`xaxis.domain` / `yaxis.domain` (with `yaxis2` following `yaxis`), axis pushes from inside the paper, legend, paper shapes",
      data: [bar('a', deaths, '#EF553B'), line('b', population)],
      layout: base({
        margin: { l: 10, r: 10, t: 10, b: 10 },
        showlegend: true,
        xaxis: { domain: [0.1, 0.8], automargin: true, title: { text: 'Year' } },
        yaxis: { domain: [0.25, 0.9], automargin: true, title: { text: 'Deaths' } },
        yaxis2: { ...right, automargin: true, title: { text: 'People' } },
        shapes: [{ type: 'line', xref: 'paper', yref: 'paper', x0: 0, x1: 1, y0: 0.1, y1: 0.1, line: { width: 1 } }, { type: 'line', xref: 'paper', x0: 0, x1: 1, y0: 300, y1: 300, line: { width: 1, color: 'blue' } }],
        annotations: [{ xref: 'paper', yref: 'paper', x: 1, y: 0, text: 'source', showarrow: false, xanchor: 'right' }],
      }),
    },
    {
      name: 'title standoff',
      note: '`title.standoff` with one y axis: from the labels, not the axis; automargin makes room',
      data: [{ type: 'bar', x: ['a long name', 'another long one', 'yet another long name', 'short'], y: [12000, 30000, 22000, 8000] }],
      layout: base({
        margin: { l: 0, r: 10, t: 10, b: 0 },
        xaxis: { automargin: true, tickangle: -45, title: { text: 'Name', standoff: 20 } },
        yaxis: { automargin: true, title: { text: 'Count', standoff: 0 } },
      }),
    },
  ]
}

/** Panels on `xaxis2` / `yaxis2` (each axis with a `domain`), and `scaleanchor`s. */
export function subplotConfigs(): SvgConfig[] {
  const jh = jointHist(24)
  const maxCount = Math.max(...jh.counts.flat())
  const tickCounts = [0, 1, ...range(6, p => 10 ** (p + 1)).filter(v => v <= maxCount)]
  const xMarg = jh.centers.map((_, i) => jh.counts.reduce((sum, row) => sum + row[i], 0))
  const yMarg = jh.counts.map(row => row.reduce((sum, v) => sum + v, 0))
  const margMax = Math.max(...xMarg, ...yMarg) * 1.05
  const count = { showgrid: true, gridcolor: '#e0e0e0', zeroline: false, nticks: 3, tickfont: { size: 9, color: '#222' }, tickformat: '~s', range: [0, margMax] as [number, number] }
  const pts = (n: number, seed: number) => walk(n, seed, 8, 40)
  return [
    {
      name: 'subplots: heatmap with marginals, `scaleanchor` (tomat JointHistPlot)',
      note: "the heatmap on `x` / `y` (domains `[0, 0.78]`, `y` anchored to `x`'s scale: the wider axis widens its range), its marginals as bars on `x` / `y2` and horizontal bars on `x2` / `y` (domains `[0.82, 1]`, count axes `~s`, 3 ticks), the colorbar beside them",
      data: [
        {
          type: 'heatmap', x: jh.centers, y: jh.centers, z: jh.counts.map(row => row.map(v => v > 0 ? Math.log10(v + 1) : 0)),
          colorscale: TOMAT_SCALE, zauto: false, zmin: 0, zmax: Math.log10(maxCount + 1), zsmooth: false, customdata: jh.counts,
          hovertemplate: 'true=%{x:.3g}<br>pred=%{y:.3g}<br>count=%{customdata:,.0f}<extra></extra>',
          colorbar: {
            title: { text: 'count', font: { color: '#222' } }, tickfont: { color: '#222' }, thickness: 12, len: 0.7, x: 1.12, y: 0.39,
            tickvals: tickCounts.map(n => Math.log10(n + 1)), ticktext: tickCounts.map(n => n >= 1000 ? `${n / 1000}k` : String(n)),
          },
        },
        { type: 'bar', x: jh.centers, y: xMarg, marker: { color: '#1976d2' }, showlegend: false, hovertemplate: 'true=%{x:.3g}<br>count=%{y:,.0f}<extra></extra>', xaxis: 'x', yaxis: 'y2' },
        { type: 'bar', x: yMarg, y: jh.centers, orientation: 'h', marker: { color: '#388e3c' }, showlegend: false, hovertemplate: 'pred=%{y:.3g}<br>count=%{x:,.0f}<extra></extra>', xaxis: 'x2', yaxis: 'y' },
      ],
      layout: {
        width: 640,
        height: 600,
        margin: { t: 30, r: 80, b: 60, l: 80 },
        showlegend: false,
        font: { color: '#222' },
        xaxis: { domain: [0, 0.78], range: [jh.lo, jh.hi], title: { text: 'true (e/Å³)' }, gridcolor: '#e0e0e0', zeroline: false },
        yaxis: { domain: [0, 0.78], range: [jh.lo, jh.hi], title: { text: 'pred (e/Å³)' }, gridcolor: '#e0e0e0', zeroline: false, scaleanchor: 'x', scaleratio: 1 },
        xaxis2: { domain: [0.82, 1], ...count },
        yaxis2: { domain: [0.82, 1], ...count },
        shapes: [{ type: 'line', xref: 'x', yref: 'y', x0: jh.lo, x1: jh.hi, y0: jh.lo, y1: jh.hi, line: { color: '#d32f2f', width: 1.2, dash: 'dash' } }],
      },
    },
    {
      name: 'subplots: side by side, sharing `y`',
      note: "lines on `x` / `y` and bars on `x2` / `y` (domains `[0, 0.45]` / `[0.55, 1]`): both panels' x gridlines, `y`'s across both; `x2` categories, titled; a shape on `x2` and an annotation on `x2` / `y`",
      data: [
        { type: 'scatter', mode: 'lines+markers', name: 'walk', x: x10, y: pts(10, 71) },
        { type: 'bar', name: 'counts', x: ['a', 'b', 'c', 'd'], y: [30, 52, 41, 47], xaxis: 'x2' },
      ],
      layout: base({
        showlegend: true,
        xaxis: { domain: [0, 0.45], title: { text: 'step' } },
        xaxis2: { domain: [0.55, 1], title: { text: 'group' }, showline: true },
        shapes: [{ type: 'rect', xref: 'x2', yref: 'paper', x0: 0.5, x1: 1.5, y0: 0, y1: 1, fillcolor: 'rgba(255,165,0,0.2)', line: { width: 0 } }],
        annotations: [{ xref: 'x2', yref: 'y', x: 'b', y: 52, yshift: 10, text: 'most', showarrow: false }],
      }),
    },
    {
      name: 'subplots: 2×2 grid, an empty panel',
      note: "`x` / `y`, `x` / `y2`, `x2` / `y2` with data; nothing on `x2` / `y`, so no panel there, but `x2` is anchored to `y` (its default): its labels sit below `y`'s domain, under the empty corner; each axis's own domain",
      data: [
        { type: 'scatter', mode: 'lines', name: 'a', x: x10, y: pts(10, 81) },
        { type: 'scatter', mode: 'markers', name: 'b', x: x10, y: pts(10, 82), yaxis: 'y2' },
        { type: 'bar', name: 'c', x: x10, y: pts(10, 83), xaxis: 'x2', yaxis: 'y2' },
      ],
      layout: base({
        height: 420,
        xaxis: { domain: [0, 0.47] },
        xaxis2: { domain: [0.53, 1] },
        yaxis: { domain: [0, 0.46] },
        yaxis2: { domain: [0.54, 1] },
      }),
    },
    {
      name: '`scaleanchor`: `x` to `y`, `scaleratio` 2, `constraintoward`',
      note: "x keeps two px per unit to y's one; the plot is wide, so x's range widens, from the left (`constraintoward: 'left'`)",
      data: [{ type: 'scatter', mode: 'markers', x: [0, 1, 2, 3, 4], y: [0, 3, 1, 4, 2] }],
      layout: base({ xaxis: { scaleanchor: 'y', scaleratio: 2, constraintoward: 'left' } }),
    },
    {
      name: '`scaleanchor`: `y` to `x`, the taller axis widens',
      note: "a narrow plot: y has more px per unit, so its range widens about the top (`constraintoward: 'top'`); autoranged both",
      data: [{ type: 'scatter', mode: 'lines+markers', x: [0, 10, 20, 30], y: [0, 5, 2, 8] }],
      layout: base({ width: 300, height: 400, yaxis: { scaleanchor: 'x', constraintoward: 'top' } }),
    },
  ]
}

function shapeConfigs(): SvgConfig[] {
  const x8 = range(8, i => i + 1)
  const months = range(12, i => `2024-${String(i + 1).padStart(2, '0')}-01`)
  const monthly = (name: string, k: number) => ({ type: 'scatter' as const, mode: 'lines' as const, name, x: months, y: range(12, i => 0.6 + k * 0.1 + ((i * 7 + k * 3) % 5) * 0.06) })
  const icon = (color: string, shape: string) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 20">${shape.replace(/C/g, color)}</svg>`)}`
  const bus = (color: string) => icon(color, '<rect x="2" y="3" width="36" height="12" rx="3" fill="C"/><circle cx="10" cy="16" r="3" fill="#333"/><circle cx="30" cy="16" r="3" fill="#333"/>')
  const badge = icon('#9467bd', '<rect width="40" height="20" rx="10" fill="C"/><text x="20" y="14" font-size="11" text-anchor="middle" fill="#fff">pltly</text>')
  const years = range(8, i => 2017 + i)
  const COLORS = ['#1f77b4', '#ff7f0e', '#2ca02c']
  const share = (k: number) => years.map((_, i) => 20 + 12 * k + ((i * 5 + k * 3) % 7))
  return [
    {
      name: 'images: icons at line ends (hbt UnifiedChart)',
      note: "data-URI icons on the axes (`xanchor: 'left'`, `yanchor: 'middle'`, `sizex` / `sizey` in axis units, `opacity: 0.6`), past each line's last point, in an x range set to fit them (images don't widen it); one runs past the plot's right edge and is clipped there",
      data: [0, 1, 2].map(k => ({ type: 'scatter' as const, mode: 'lines' as const, name: `m${k}`, x: years, y: share(k), line: { color: COLORS[k] } })),
      layout: base({
        xaxis: { range: [2016.7, 2024.8] },
        images: [0, 1, 2].map(k => ({
          source: bus(COLORS[k]),
          x: 2024.1 + (k === 2 ? 0.25 : 0),
          y: share(k)[7],
          xref: 'x' as const,
          yref: 'y' as const,
          xanchor: 'left' as const,
          yanchor: 'middle' as const,
          sizex: 0.6,
          sizey: 6,
          opacity: 0.6,
        })),
      }),
    },
    {
      name: 'images: paper, layers, sizing',
      note: "a paper badge above the plot's top right (unclipped); a stretched paper watermark and a `fill`ed axis image under the gridlines; `contain` aligned by `center` / `bottom` anchors; one without a `source`, not drawn",
      data: [{ type: 'bar', x: range(6, i => 2018 + i), y: [5, 7, 4, 8, 6, 3] }],
      layout: base({
        margin: { ...MARGIN, t: 40 },
        images: [
          { source: badge, x: 1, y: 1.02, xanchor: 'right', yanchor: 'bottom', sizex: 0.15, sizey: 0.1 },
          { source: bus('#cccccc'), x: 0, y: 1, sizex: 1, sizey: 1, sizing: 'stretch', layer: 'below', opacity: 0.3 },
          { source: bus('#2ca02c'), xref: 'x', yref: 'y', x: 2019.5, y: 6, sizex: 1, sizey: 1, sizing: 'fill', layer: 'below' },
          { source: badge, xref: 'x', yref: 'y', x: 2022, y: 1, xanchor: 'center', yanchor: 'bottom', sizex: 1.5, sizey: 2.5 },
          { x: 0.5, y: 0.5, sizex: 0.2, sizey: 0.2 },
        ],
      }),
    },
    {
      name: 'shapes: today line (crashes YTD)',
      note: 'dotted full-height line at a date, over the traces; default `xref`',
      data: [monthly('a', 0), monthly('b', 1)],
      layout: base({ shapes: [{ type: 'line', x0: '2024-08-17', x1: '2024-08-17', y0: 0, y1: 1, yref: 'paper', line: { color: '#333', width: 1, dash: 'dot' } }] }),
    },
    {
      name: 'shapes: shaded years (crashes annotations)',
      note: 'full-height rects without outline, under the gridlines and bars; they also widen the x autorange',
      data: [{ type: 'bar', x: range(6, i => 2018 + i), y: [5, 7, 4, 8, 6, 3] }],
      layout: base({
        shapes: [
          { type: 'rect', xref: 'x', yref: 'paper', x0: 2022.5, x1: 2025.5, y0: 0, y1: 1, fillcolor: 'rgba(216, 96, 96, 0.13)', line: { color: 'rgba(216, 96, 96, 0.4)', width: 0 }, layer: 'below' },
          { type: 'rect', xref: 'x', yref: 'paper', x0: 2018.5, x1: 2019.5, y0: 0, y1: 1, fillcolor: 'rgba(96, 144, 216, 0.13)', line: { width: 0 }, layer: 'below' },
        ],
      }),
    },
    {
      name: 'shapes: shaded months, epoch ms (path notes)',
      note: 'rect edges as local epoch ms on a date axis, with an explicit range',
      data: [monthly('a', 0)],
      layout: base({
        xaxis: { range: ['2023-12-15', '2024-12-15'] },
        shapes: [{ type: 'rect', xref: 'x', yref: 'paper', x0: new Date(2024, 1, 16).getTime(), x1: new Date(2024, 4, 16).getTime(), y0: 0, y1: 1, fillcolor: 'rgba(200, 150, 40, 0.10)', line: { width: 0 }, layer: 'below' }],
      }),
    },
    {
      name: 'shapes: 100% line (path Rides, hbt Jobs)',
      note: 'full-width line at a y value above the data, so it stretches the y autorange; a legend below moves the plot area',
      data: [monthly('a', 0), monthly('b', 1)],
      layout: base({ showlegend: true, legend: { orientation: 'h', y: -0.15 }, yaxis: { tickformat: ',.0%' }, shapes: [{ type: 'line', xref: 'paper', x0: 0, y0: 1.2, x1: 1, y1: 1.2, line: { color: '#777', width: 1 } }] }),
    },
    {
      name: 'shapes: dividers on a category axis (path week)',
      note: 'numbers between categories (`x0: 1.5`), and a category by name',
      data: [{ type: 'bar', x: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], y: [3, 5, 2, 6, 4] }],
      layout: base({
        shapes: [
          ...[1.5, 3.5].map(x => ({ type: 'line' as const, xref: 'x' as const, yref: 'paper' as const, x0: x, x1: x, y0: 0, y1: 1, line: { color: 'rgba(128, 128, 128, 0.6)', width: 1 } })),
          { type: 'line', x0: 'Tue', x1: 'Thu', y0: 4, y1: 4, line: { width: 3, dash: 'dash' } },
        ],
      }),
    },
    {
      name: 'shapes: on both axes, clipped, every default',
      note: 'data-positioned shapes reaching out of the ranges; below ones under those in paper coordinates',
      data: [{ type: 'scatter', mode: 'markers', x: x8, y: [5, 4, 6, 3, 7, 5, 4, 6] }],
      layout: base({
        xaxis: { range: [0, 9] },
        yaxis: { range: [2, 8] },
        shapes: [
          { x0: 2, x1: 4, y0: 3, y1: 5 },
          { type: 'rect', x0: 7, x1: 12, y0: 6, y1: 11, fillcolor: '#cde', line: { color: '#246', width: 4 }, opacity: 0.5 },
          { type: 'rect', x0: -3, x1: 1, y0: 0, y1: 4, fillcolor: '#edc', layer: 'below' },
          { type: 'line', x0: -1, y0: 1, x1: 10, y1: 9, line: { color: '#c33', dash: 'longdashdot' }, layer: 'below' },
          { type: 'rect', xref: 'paper', yref: 'paper', x0: 0.4, x1: 0.6, y0: -0.1, y1: 1.05, fillcolor: 'rgba(0, 0, 0, 0.08)', line: { width: 1 }, layer: 'below' },
          { type: 'line', xref: 'x', yref: 'paper', x0: 5, x1: 5, y0: -0.15, y1: 1.1, line: { width: 2 } },
          { type: 'line', xref: 'paper', yref: 'y', x0: -0.1, x1: 1.1, y0: 7, y1: 7, line: { width: 2 }, visible: true },
          { type: 'rect', x0: 1, x1: 2, y0: 1, y1: 2, visible: false },
        ],
      }),
    },
    {
      name: 'shapes: paths, and sizes in px (hbt Crowding tear)',
      note: "a zigzag across the plot in paper x and px about a paper y (`ysizemode: 'pixel'`); a filled path and a curve on the axes, widening autorange to their drawn points (not the curve's control point); px-sized marks on data anchors, padding the range by what they reach",
      data: [{ type: 'scatter', mode: 'lines', x: x8, y: [5, 4, 6, 3, 7, 5, 4, 6] }],
      layout: base({
        shapes: [
          { type: 'path', xref: 'paper', yref: 'paper', ysizemode: 'pixel', yanchor: 0.55, path: 'M 0,0 ' + Array.from({ length: 40 }, (_, i) => `L ${(i + 1) / 40},${i % 2 ? 2.5 : -2.5}`).join(' '), line: { color: '#444', width: 1 }, opacity: 0.6 },
          { type: 'path', path: 'M 2,3 L 4,3 L 3,1.5 Z', fillcolor: 'rgba(200, 80, 80, 0.4)', line: { width: 1 } },
          { type: 'path', path: 'M 5,6 Q 6.5,12 9,7', line: { color: '#36c', width: 2, dash: 'dot' }, layer: 'below' },
          { type: 'line', ysizemode: 'pixel', yanchor: 7, x0: 5, x1: 5, y0: 0, y1: 30, line: { color: '#2a2', width: 3 } },
          { type: 'rect', xsizemode: 'pixel', ysizemode: 'pixel', xanchor: 1, yanchor: 4, x0: -6, x1: 6, y0: -6, y1: 6, fillcolor: '#fc0', line: { width: 0 } },
        ],
      }),
    },
  ]
}

/** `layout.annotations`, as crashes, path, hbt and `useRepelLabels` use them. */
function annotationConfigs(): SvgConfig[] {
  const years = range(8, i => 2016 + i)
  const totals = [512, 498, 555, 601, 640, 702, 688, 621]
  const stacks = [0.5, 0.3, 0.2].map((f, k) => ({ type: 'bar' as const, name: 'abc'[k], x: years, y: totals.map(t => Math.round(t * f)) }))
  const months = range(12, i => `2024-${String(i + 1).padStart(2, '0')}-01`)
  const monthly = { type: 'scatter' as const, mode: 'lines' as const, x: months, y: range(12, i => 40 + ((i * 7) % 5) * 12) }
  const line = { type: 'scatter' as const, mode: 'lines+markers' as const, x: years, y: totals }
  const arrow = { showarrow: true, arrowhead: 0 as const }
  return [
    {
      name: 'annotations: stack totals (crashes)',
      note: '`yshift` above each stack; the labels push the y autorange up',
      data: stacks,
      layout: base({ barmode: 'stack', annotations: years.map((x, i) => ({ x, y: stacks.reduce((n, t) => n + t.y[i], 0), text: String(totals[i]), showarrow: false, yshift: 10, font: { size: 10, color: '#333' } })) }),
    },
    {
      name: 'annotations: single-trace totals, anchored (crashes)',
      note: "`yanchor: 'bottom'` + `yshift`, larger font; categories by name",
      data: [{ type: 'bar', x: ['a', 'b', 'c', 'd'], y: [5, 9, 3, 7] }],
      layout: base({ annotations: ['a', 'b', 'c', 'd'].map((x, i) => ({ x, y: [5, 9, 3, 7][i], text: `<b>${[5, 9, 3, 7][i]}k</b>`, showarrow: false, yshift: 6, yanchor: 'bottom' as const, font: { size: 13 } })) }),
    },
    {
      name: 'annotations: icon in a shaded range (crashes)',
      note: "`xref: 'x'`, `yref: 'paper'`, right / top anchors, `captureevents`",
      data: stacks,
      layout: base({
        barmode: 'stack',
        shapes: [{ type: 'rect', xref: 'x', yref: 'paper', x0: 2020.5, x1: 2023.5, y0: 0, y1: 1, fillcolor: 'rgba(216, 96, 96, 0.13)', line: { width: 0 }, layer: 'below' }],
        annotations: [{ xref: 'x', yref: 'paper', x: 2023.35, y: 0.97, xanchor: 'right', yanchor: 'top', text: '⚠', font: { size: 20, color: '#d86060' }, showarrow: false, captureevents: true }],
      }),
    },
    {
      name: 'annotations: numbered notes with hovertext (path)',
      note: 'bordered boxes at epoch-ms dates at the top of the plot; the last is too far right for its label',
      data: [monthly],
      layout: base({
        annotations: [
          [1, new Date(2024, 2, 10).getTime(), 'Short note (Mar 2024)'],
          [12, new Date(2024, 10, 25).getTime(), 'A note long enough to need the left side<br>and a second line'],
        ].map(([n, x, hovertext]) => ({ xref: 'x' as const, yref: 'paper' as const, x: x as number, y: 1, yanchor: 'top' as const, text: `${n}`, font: { size: 11, color: '#a67c1a' }, bordercolor: '#a67c1a', borderwidth: 1, borderpad: 2, showarrow: false, hovertext: hovertext as string, captureevents: true })),
      }),
    },
    {
      name: 'annotations: an inactive-span note with its own hoverlabel (ctbk)',
      note: "a shaded span, its ⓘ at the span's right edge; the hover label is the note's `hoverlabel` (translucent white, dark text), over the layout's dark one",
      data: [monthly],
      layout: base({
        hoverlabel: { bgcolor: '#222', font: { color: '#eee' } },
        shapes: [{ type: 'rect', xref: 'x', x0: new Date(2024, 4, 1).getTime(), x1: new Date(2024, 7, 1).getTime(), yref: 'paper', y0: 0, y1: 1, fillcolor: 'rgba(96, 144, 216, 0.13)', line: { width: 0 } }],
        annotations: [{
          xref: 'x', x: new Date(2024, 7, 1).getTime(), xanchor: 'right', yref: 'paper', y: 0.99, yanchor: 'top', text: 'ⓘ', showarrow: false,
          font: { size: 16, color: '#4a78c0' },
          hovertext: '<b>Station inactive</b>: no rides May–Jul 2024.<br>No trips start or end here.',
          hoverlabel: { bgcolor: 'rgba(255,255,255,0.95)', font: { color: '#333' } },
        }],
      }),
    },
    {
      name: 'annotations: lines to points (hbt)',
      note: '`showarrow` with `arrowhead: 0` and pixel `ax` / `ay`, two lines, a background; they widen both autoranges',
      data: [line],
      layout: base({
        annotations: [
          { x: 2021, y: 702, text: 'Peak: 702', ...arrow, ax: 30, ay: -25, font: { size: 11 } },
          { x: 2017, y: 498, text: '2017: counts<br>lost on 9/11', ...arrow, arrowcolor: '#c33', ax: 0, ay: 40, font: { size: 10 }, bgcolor: 'rgba(255, 255, 255, 0.8)' },
          { x: 2023, y: 621, text: '621 (88%)', ...arrow, ax: -12, ay: 35, xanchor: 'right', font: { size: 11 } },
          { x: 2016, y: 512, text: 'first', ...arrow, ax: 20, ay: -30, xanchor: 'left' },
        ],
      }),
    },
    {
      name: 'annotations: right-end labels (hbt Jobs)',
      note: '`xanchor: left` + `xshift` past the last point widens the x autorange; one sits above the plot at `y: 1` paper',
      data: [line],
      layout: base({
        annotations: [
          { x: 2023, y: 621, text: 'Jobs: 112%', xanchor: 'left', showarrow: false, xshift: 6, font: { size: 11 } },
          { x: 2019, y: 1, yref: 'paper', yanchor: 'bottom', showarrow: false, text: 'method changed', font: { size: 10 } },
        ],
      }),
    },
    {
      name: 'annotations: boxes on a hidden arrow (hbt Unified)',
      note: "plotly's default arrowhead, on a zero-length arrow in `rgba(0,0,0,0)`: nothing of the arrow shows, and the boxes sit by their `yanchor` at `ax` / `ay` on the axes",
      data: [line],
      layout: base({
        annotations: ([['top', 640, '1 bus lane:<br>~4k / lane-hr<br>~50 / vehicle'], ['bottom', 560, '2+2 car lanes:<br>&lt; 2k / lane-hr<br>1.3 / vehicle']] as const).map(([yanchor, y, text]) => ({
          text, x: 2018, y, ax: 2018, ay: y, axref: 'x' as const, ayref: 'y' as const, yanchor,
          font: { color: '#333', size: 10 }, arrowcolor: 'rgba(0,0,0,0)', bgcolor: 'rgba(255, 255, 255, 0.8)', borderpad: 4,
        })),
      }),
    },
    {
      name: 'annotations: an `undefined` font size is unset (hbt Unified)',
      note: "`font: { size: narrow ? 10 : undefined }`: plotly's `coerce` reads an `undefined` as unset, so the boxes take the layout's size (not `NaN`)",
      data: [line],
      layout: base({
        annotations: ([['top', 640, '1 bus lane:<br>~4k / lane-hr'], ['bottom', 560, '2+2 car lanes:<br>&lt; 2k / lane-hr']] as const).map(([yanchor, y, text]) => ({
          text, x: 2018, y, ax: 2018, ay: y, axref: 'x' as const, ayref: 'y' as const, yanchor, xanchor: undefined,
          font: { color: '#333', size: undefined }, arrowcolor: 'rgba(0,0,0,0)', bgcolor: 'rgba(255, 255, 255, 0.8)', borderpad: 4,
        })),
      }),
    },
    {
      name: 'annotations: HTML entities (hbt)',
      note: "plotly's entities (`&lt;`, `&amp;`, `&deg;`, numeric) decode, after the tags are read: `&lt;b&gt;` is text, not bold; unknown ones stay as written",
      data: [line],
      layout: base({
        annotations: [
          { x: 2017, y: 560, text: 'n &lt; 30 &amp;&amp; &gt; 2&times;', showarrow: false, font: { size: 11 } },
          { x: 2020, y: 640, text: '<b>&lt;b&gt;</b> is text<br>5&deg;C &plusmn; 1, &#946;&#x3b2;', showarrow: false, font: { size: 11 } },
          { x: 2022, y: 540, text: '&copy; &foo; &amp', showarrow: false, font: { size: 11 } },
        ],
      }),
    },
    {
      name: 'annotations: repel connectors (useRepelLabels)',
      note: "`axref: 'x'` / `ayref: 'y'`, `standoff: 4`; a text past the data widens the ranges",
      data: [line],
      layout: base({
        annotations: [[2018, 555, 2018.6, 430], [2021, 702, 2022.5, 760], [2016, 512, 2015.2, 600]].map(([x, y, ax, ay]) => ({ x, y, ax, ay, xref: 'x' as const, yref: 'y' as const, axref: 'x' as const, ayref: 'y' as const, text: `${x}`, ...arrow, arrowsize: 1, standoff: 4, xanchor: 'center' as const, yanchor: 'middle' as const, font: { size: 11, color: '#246' }, arrowcolor: '#89a', arrowwidth: 1 })),
      }),
    },
    {
      name: 'annotations: paper positions, anchors by thirds',
      note: 'paper-referenced `auto` anchors, `align`, borders, opacity, off-paper clamping, hidden and out-of-range ones',
      data: [line],
      layout: base({
        xaxis: { range: [2016.5, 2022.5] },
        annotations: [
          ...[0, 0.5, 1].flatMap(x => [0, 0.5, 1].map(y => ({ xref: 'paper' as const, yref: 'paper' as const, x, y, text: `${x},${y}`, showarrow: false }))),
          { xref: 'paper', yref: 'paper', x: 0.25, y: 0.75, text: 'left<br>aligned lines', align: 'left', showarrow: false, bordercolor: '#246', borderwidth: 3, borderpad: 5, bgcolor: '#def', opacity: 0.6 },
          { xref: 'paper', yref: 'paper', x: 0.75, y: 0.25, text: 'right<br>aligned lines', align: 'right', showarrow: false, xshift: -7, yshift: -4 },
          { xref: 'paper', yref: 'paper', x: 1, y: 0.7, text: 'kept on the paper', ...arrow, ax: 400, ay: 0 },
          { xref: 'paper', yref: 'paper', x: 0.5, y: 0.62, text: 'covers its point', ...arrow, ax: 2, ay: 2 },
          { x: 2016, y: 600, text: 'out of range', showarrow: false },
          { x: 2019, y: 600, text: 'hidden', showarrow: false, visible: false },
          { x: 2018, y: 640, ...arrow, ax: 0, ay: -20, bordercolor: '#c33', borderwidth: 2 },
        ],
      }),
    },
  ]
}

/** `line.shape`, `marker.opacity`, `marker.pattern`, `barnorm`. */
function markStyleConfigs(): SvgConfig[] {
  const x8 = range(8, i => i + 1)
  const years = range(8, i => 2019 + i)
  const weeks = days('2026-01-04', 20, 7)
  const deaths = [[120, 95, 60, 20, 44, 71, 80, 30], [40, 60, 12, 80, 30, 22, 50, 25], [15, 3, 70, 10, 44, 25, 9, 61]]
  const COLORS = ['#EF553B', '#636EFA', '#00CC96']
  const stacked = (extra: (k: number) => object = () => ({})): Trace[] => deaths.map((y, k) => ({ type: 'bar', name: `T${k}`, x: years, y, marker: { color: COLORS[k] }, ...extra(k) }))
  const SHAPES = ['/', '\\', 'x', '-', '|', '+', '.', ''] as const
  return [
    {
      name: 'line shapes',
      note: "`line.shape`: `'hv'`, `'vh'`, `'hvh'`, `'vhv'`, with a gap, markers, and a dash",
      data: (['hv', 'vh', 'hvh', 'vhv'] as const).map((shape, k) => ({ type: 'scatter', mode: k % 2 ? 'lines' : 'lines+markers', name: shape, x: x8, y: [3, 5, 2, null, 6, 4, 7, 1].map(v => v === null ? null : v + 8 * k), line: { shape, dash: k === 3 ? 'dash' : 'solid' } })),
      layout: base(),
    },
    {
      name: 'line shape hvh over bars (crashes Portal)',
      note: 'last year as a dotted step line over weekly bars',
      data: [
        { type: 'bar', x: weeks.slice(0, 14), y: range(14, i => 5000 + 700 * Math.sin(i)), marker: { color: '#4c78a8' } },
        { type: 'scatter', mode: 'lines', x: weeks, y: range(20, i => 4800 + 900 * Math.cos(i / 2)), line: { color: '#333', width: 1.5, dash: 'dot', shape: 'hvh' } },
      ],
      layout: base({ barmode: 'overlay', bargap: 0.15, xaxis: { type: 'date', tickformat: '%b', dtick: 'M1' }, yaxis: { rangemode: 'tozero' } }),
    },
    {
      name: 'marker opacity',
      note: "per marker, so a line shows through; the legend's is at least 0.2",
      data: [0.5, 0.05].map((opacity, k) => ({ type: 'scatter', mode: 'lines+markers', name: `${opacity}`, x: x8, y: x8.map(v => (v * (k + 2)) % 7), marker: { size: 14, opacity } })),
      layout: base({ showlegend: true }),
    },
    {
      name: 'barnorm percent (crashes CrashPlot)',
      note: 'stacked to 100 at each x; x 2021 and 2024 miss a trace. `%{y}` in the labels is the raw value, as in plotly',
      data: deaths.map((y, k) => ({ type: 'bar', name: `T${k}`, x: years, y: y.map((v, i) => i === 2 + 3 * k ? null : v), texttemplate: '%{y:.0f}%', textposition: 'inside' })),
      layout: base({ barmode: 'stack', barnorm: 'percent', showlegend: true }),
    },
    {
      name: 'barnorm fraction, relative',
      note: 'negatives add up to -1 on their own',
      data: [[3, 5, 2, 4], [1, 2, -6, 4], [-2, -3, -1, 0]].map(y => ({ type: 'bar', x: [1, 2, 3, 4], y })),
      layout: base({ barmode: 'relative', barnorm: 'fraction' }),
    },
    {
      name: 'barnorm percent, grouped',
      note: "shares of each group's sum, side by side; zeros at x 4",
      data: [[3, 5, 2, 0], [1, 2, 6, 0]].map(y => ({ type: 'bar', x: [1, 2, 3, 4], y })),
      layout: base({ barnorm: 'percent' }),
    },
    {
      name: 'offset groups, base (crashes homicides)',
      note: "two slots per year; the second holds the counted homicides and, via `base`, the hatched estimate stacked on them",
      data: [
        { type: 'bar', name: 'Deaths', x: years, y: deaths[0], offsetgroup: 'deaths', marker: { color: COLORS[0] } },
        { type: 'bar', name: 'Homicides', x: years, y: deaths[1], offsetgroup: 'homicides', marker: { color: COLORS[1] } },
        { type: 'bar', name: 'Homicides', x: years, y: deaths[2].map(v => Math.round(v / 3)), base: deaths[1], offsetgroup: 'homicides', marker: { color: COLORS[1], pattern: { shape: '/', fillmode: 'overlay', fgcolor: 'rgba(0, 0, 0, 0.5)', solidity: 0.35 } } },
      ],
      layout: base({ showlegend: true }),
    },
    {
      name: 'offset groups, stacked; base out of the stack',
      note: "groups 'a' and 'b' stack apart; the trace with a `base` isn't stacked, and (without an `offsetgroup`) gets slot `''`",
      data: [
        ...stacked(k => ({ marker: { color: COLORS[k] }, offsetgroup: k === 1 ? 'b' : 'a' })),
        { type: 'bar', name: 'based', x: years, y: range(8, i => 10 + i * 3), base: 150, marker: { color: '#ab63fa' } },
      ],
      layout: base({ barmode: 'stack', showlegend: true }),
    },
    {
      name: 'grouped, one trace with an offset',
      note: "the trace with an `offset` isn't grouped (it's placed as in overlay mode), so the other takes the full width",
      data: [
        { type: 'bar', name: 'grouped', x: years, y: deaths[0], marker: { color: COLORS[0] } },
        { type: 'bar', name: 'offset', x: years, y: deaths[1], offset: -0.45, width: 0.3, marker: { color: COLORS[1] } },
      ],
      layout: base({ showlegend: true }),
    },
    {
      name: 'bar marker opacity (path Rides)',
      note: "per bar, all but one year faded; one trace's a scalar. The legend's swatches stay opaque",
      data: stacked(k => ({ marker: { color: COLORS[k], opacity: k === 2 ? 0.5 : years.map(y => y === 2022 ? 1 : 0.3) } })),
      layout: base({ barmode: 'stack', showlegend: true }),
    },
    {
      name: 'pattern shapes',
      note: "all seven, and `''` (plain)",
      data: [{ type: 'bar', x: x8, y: x8.map(v => 9 - (v % 3)), marker: { color: '#2a7', pattern: { shape: [...SHAPES] } } }],
      layout: base(),
    },
    {
      name: 'pattern: projected part (crashes FatalitiesPerYear)',
      note: 'a hatched, otherwise transparent bar stacked on the current year; white labels; its legend entry',
      data: [
        ...stacked(() => ({ texttemplate: '%{y}', textposition: 'inside', textfont: { color: '#ffffff' } })).flatMap((t, k): Trace[] => [t, {
          type: 'bar', name: `T${k} (projected)`, legendgroup: `T${k}`, showlegend: false, x: [2026], y: [20 + 10 * k], marker: { color: 'transparent', pattern: { shape: '/', size: 6, solidity: 0.5, fgcolor: COLORS[k], fgopacity: 1 } },
          texttemplate: '%{y}*', textposition: 'inside', textfont: { color: '#ffffff' }, textangle: 0,
        }]),
        { type: 'bar', name: '* projected', x: [2026], y: [0], marker: { color: 'transparent', pattern: { shape: '/', size: 6, solidity: 0.5, fgcolor: '#888' } } },
      ],
      layout: base({ barmode: 'stack', showlegend: true }),
    },
    {
      name: 'pattern: hatched years (crashes Homicides)',
      note: "`fillmode: 'overlay'` on the last two bars of each trace",
      data: stacked(k => ({ marker: { color: COLORS[k], pattern: { shape: years.map(y => y > 2024 ? '/' as const : '' as const), fillmode: 'overlay', fgcolor: 'rgba(0, 0, 0, 0.5)', solidity: 0.35 } } })),
      layout: base(),
    },
    {
      name: 'pattern: per-bar options, outlines',
      note: "sizes, solidities, colors; translucent bars; `'overlay'`'s default contrast; a dot pattern past touching",
      data: [
        { type: 'bar', x: x8, y: x8.map(() => 4), marker: { color: '#a2f', line: { width: 2, color: '#333' }, pattern: { shape: '.', size: range(8, i => 4 + 2 * i), solidity: range(8, i => (i + 1) / 8), fgcolor: range(8, i => ['#c00', '#0a0'][i % 2]), bgcolor: range(8, i => ['#fee', 'rgba(0, 160, 0, 0.2)'][i % 2]), fgopacity: 0.8 } } },
        { type: 'bar', x: x8, y: x8.map(() => 3), marker: { color: 'rgba(200, 220, 40, 0.5)', pattern: { shape: '+', fillmode: 'overlay' } } },
        { type: 'bar', x: x8, y: x8.map(() => 3), marker: { color: range(8, i => ['#124', '#fd5'][i % 2]), pattern: { shape: 'x', fillmode: 'overlay', solidity: 0.2 } } },
        { type: 'bar', x: x8, y: x8.map(() => 3), marker: { color: range(8, i => ['#124', '#c80'][i % 2]), pattern: { shape: '|' } } },
      ],
      layout: base({ barmode: 'stack' }),
    },
    {
      name: 'pattern legend',
      note: 'swatches: 80% scale, sizes capped at 10, array sizes and solidities at 8 and 0.5, the first bar’s shape',
      data: SHAPES.map((shape, k) => ({ type: 'bar', name: `shape ${shape || 'none'}`, x: [1, 2], y: [2, 3], marker: { pattern: { shape: k === 2 ? [shape, '/'] : shape, fillmode: k % 2 ? 'overlay' : 'replace', size: k === 0 ? 14 : k === 3 ? [4, 12] : 6, solidity: k === 3 ? [0.1, 0.9] : 0.4 } } })),
      layout: base({ showlegend: true }),
    },
  ]
}

/** `seriesTraces` + `legendBelow` figures, and the layout attributes they need: `uniformtext`, rotated annotations. */
/** Scatter `fill`: each mode, linking (`tonext*` to the trace before it), autorange, legend swatches. */
function affixShadowConfigs(): SvgConfig[] {
  const hours = range(24, h => `${h % 12 || 12}${h < 12 ? 'a' : 'p'}`)
  // ctbk's station states, as % of live stations per hour; two hatched
  const states = [
    { label: 'OK', color: '#2ca02c', hatch: false },
    { label: 'Low', color: '#bcbd22', hatch: false },
    { label: 'Empty', color: '#d62728', hatch: true },
    { label: 'Full', color: '#1f77b4', hatch: true },
  ]
  const shares = range(24, h => {
    const w = [60 + 20 * Math.sin(h / 4), 15 + 5 * Math.cos(h / 3), 12 + 10 * Math.sin(h / 5 + 1) ** 2, 6 + 4 * Math.cos(h / 2) ** 2]
    const total = w.reduce((a, b) => a + b, 0)
    return w.map(v => 100 * v / total)
  })
  const halo = '0 0 2px #000, 0 0 3px #000'
  return [
    {
      name: 'stacked % by hour, hatched, haloed labels (ctbk SmgByHour)',
      note: "white labels, a dark `textfont.shadow` on the hatched states and `'none'` on the rest; `uniformtext` hides those that don't fit; y `ticksuffix: '%'`",
      data: states.map((st, k) => ({
        type: 'bar' as const, name: st.label, x: hours, y: shares.map(s => s[k]),
        marker: st.hatch ? { color: st.color, pattern: { shape: '/' as const, fgcolor: '#222', bgcolor: st.color, size: 6, solidity: 0.35 } } : { color: st.color },
        texttemplate: '%{y:.0f}%', textposition: 'inside' as const, insidetextanchor: 'middle' as const,
        textfont: { size: 10, color: '#fff', shadow: st.hatch ? halo : 'none' },
      })),
      layout: base({
        barmode: 'stack', uniformtext: { minsize: 9, mode: 'hide' }, bargap: 0.08,
        xaxis: { type: 'category', tickfont: { size: 11 } },
        yaxis: { range: [0, 100], ticksuffix: '%', tickfont: { size: 11 } },
        margin: { t: 8, r: 8, b: 30, l: 40 },
      }),
    },
    {
      name: 'tick prefixes and suffixes',
      note: "y: `$…k` with the `$` on the first tick only; x (dates): ` ET` on the last tick; y2: array ticks, whose labels get neither (as in plotly)",
      data: [
        { type: 'scatter', mode: 'lines', name: 'revenue', x: months('2024-01', 12), y: walk(12, 7, 30, 120) },
        { type: 'scatter', mode: 'lines', name: 'share', x: months('2024-01', 12), y: walk(12, 3, 8, 50), yaxis: 'y2' },
      ],
      layout: base({
        xaxis: { ticksuffix: ' ET', showticksuffix: 'last' },
        yaxis: { tickprefix: '$', ticksuffix: 'k', showtickprefix: 'first', showticksuffix: 'all' },
        yaxis2: { overlaying: 'y', side: 'right', tickvals: [0, 25, 50, 75, 100], ticksuffix: '%', range: [0, 100] },
        margin: { ...MARGIN, r: 50 },
      }),
    },
    {
      name: 'text shadows on labels and the legend sample',
      note: "`'auto'` (an outline in the contrast of the text color), CSS, per point; a labels-only trace's \"Aa\" takes its first point's shadow; legend below, so the padded x range doesn't depend on measured text",
      data: [
        { type: 'scatter', mode: 'markers+text', name: 'auto', x: range(5, i => i), y: [3, 4, 3.5, 4.5, 4], text: range(5, i => `p${i}`), textposition: 'top center', marker: { size: 10 }, textfont: { size: 14, color: '#ffeb3b', shadow: 'auto' } },
        { type: 'scatter', mode: 'text', name: 'css', x: range(5, i => i), y: [2, 2.5, 2, 2.5, 2], text: range(5, i => `q${i}`), textfont: { size: 14, color: '#fff', shadow: '1px 1px 2px #000' } },
        { type: 'scatter', mode: 'text', name: 'per point', x: range(5, i => i), y: [1, 1, 1, 1, 1], text: range(5, i => `r${i}`), textfont: { size: 14, color: '#fff', shadow: ['auto', 'none', '0 0 3px red', 'auto', 'none'] } },
      ],
      layout: base({ showlegend: true, legend: { orientation: 'h' }, yaxis: { range: [0, 5.5] } }),
    },
  ]
}

function spanConfigs(): SvgConfig[] {
  const years = range(8, i => `${2017 + i}`)
  return [{
    name: "`<span style>`: an export title, legend names, an annotation (ctbk's PlotDownload)",
    note: "ctbk's `exportLayout` title (a smaller, muted credit line); legend names and a note with spans of other sizes, colors, weights and families: run widths set the legend's and the note's boxes",
    data: [
      { type: 'bar' as const, name: 'JC <span style="font-size: 10px; color: #999">(Jersey City)</span>', x: years, y: years.map((_, i) => 40 + 9 * i) },
      { type: 'bar' as const, name: '<span style="font-weight: 700">HOB</span> <span style="font-family: Courier New, monospace">Hoboken</span>', x: years, y: years.map((_, i) => 25 + 4 * i) },
    ],
    layout: base({
      barmode: 'stack', showlegend: true,
      title: {
        text: 'Citi Bike rides, by year<br><span style="font-size: 15px; color: #666">JC + HOB · ctbk.dev</span>',
        x: 0.5, xanchor: 'center', y: 0.97, yanchor: 'top', font: { size: 24, color: '#222' },
      },
      margin: { t: 90, r: 8, b: 30, l: 40 },
      xaxis: { type: 'category' },
      annotations: [{
        x: '2020', y: 70, text: 'COVID <span style="font-size: 9px; color: rgb(200, 0, 0)">(<b>−</b> rides)</span>',
        showarrow: true, arrowhead: 0, ax: 0, ay: -40, bgcolor: '#fff', bordercolor: '#999', borderwidth: 1,
      }],
    }),
  }]
}

function scatterTextConfigs(): SvgConfig[] {
  const hours = range(24, h => `${h}`)
  const wave = (phase: number, amp: number, base: number) => range(24, h => Math.round(base + amp * Math.sin((h + phase) / 24 * 2 * Math.PI) + amp / 3 * Math.sin((h + phase) / 6 * 2 * Math.PI)))
  // peak and trough labels only (path's HourlyPlot `marks`)
  const marked = (y: number[]) => {
    const [hi, lo] = [y.indexOf(Math.max(...y)), y.indexOf(Math.min(...y))]
    return y.map((v, i) => i === hi || i === lo ? `${(v / 1000).toFixed(1)}k` : '')
  }
  const stations = ['WTC', '33rd', 'JSQ', 'Hoboken', 'Newark', 'Grove', 'Exchange']
  const entries = [41200, 30100, 27800, 25200, 22900, 9800, 8700]
  const exits = [38800, 32300, 26900, 26600, 21800, 10400, 8100]
  const ratios = exits.map((x, i) => x / entries[i] - 1)
  const positions = ['top left', 'top center', 'top right', 'middle left', 'middle center', 'middle right', 'bottom left', 'bottom center', 'bottom right'] as const
  return [
    {
      name: 'scatter labels: peaks and troughs on lines (path Hourly)',
      note: "`lines+text`, `texttemplate: '%{text}'`, `top center`, size 10, `cliponaxis: false`: labels at the max / min of each line, the top one past the plot area",
      data: [
        { name: 'Weekday', y: wave(0, 9000, 14000) },
        { name: 'Saturday', y: wave(3, 5000, 8000) },
        { name: 'Sunday', y: wave(5, 4000, 6500) },
      ].map(({ name, y }) => ({
        type: 'scatter' as const, mode: 'lines+text' as const, name, x: hours, y, text: marked(y),
        textposition: 'top center' as const, texttemplate: '%{text}', cliponaxis: false, textfont: { size: 10 },
      })),
      layout: base({ showlegend: true, yaxis: { range: [0, 22000] }, xaxis: { type: 'category' } }),
    },
    {
      name: 'scatter labels: ratio line over bars, outlined markers (path EntriesVsExits)',
      note: '`lines+markers+text` on `y2`, `marker.line` black 1px, `%` labels above the markers in the line color; overlay bars; tilted category ticks',
      data: [
        { type: 'bar', name: 'Entries', x: stations, y: entries, marker: { color: '#4c78a8' } },
        { type: 'bar', name: 'Exits', x: stations, y: exits, marker: { color: '#f58518' }, opacity: 0.6 },
        {
          type: 'scatter', name: 'Exits / entries − 1', x: stations, y: ratios, yaxis: 'y2', mode: 'lines+markers+text',
          line: { color: '#e4c000', width: 2 }, marker: { color: '#e4c000', size: 8, line: { color: '#000', width: 1 } },
          text: ratios.map(r => `${r >= 0 ? '+' : ''}${(r * 100).toFixed(0)}%`), textposition: 'top center', textfont: { color: '#e4c000', size: 11 },
        },
      ],
      layout: base({ showlegend: true, barmode: 'overlay', xaxis: { tickangle: -30 }, yaxis2: { overlaying: 'y', side: 'right', tickformat: '.0%', zeroline: false } }),
    },
    {
      name: 'scatter labels: every position, around markers and alone',
      note: 'nine `textposition`s per point (an array), with 12px markers and without; multi-line labels; per-point `textfont`',
      data: [
        {
          type: 'scatter', mode: 'markers+text', name: 'markers', x: range(9, i => i), y: range(9, () => 2), marker: { size: 12 },
          text: positions.map(p => p.replace(' ', '<br>')), textposition: [...positions], textfont: { size: range(9, i => 9 + i), color: range(9, i => i % 2 ? '#d62728' : '#2ca02c') },
        },
        { type: 'scatter', mode: 'text', name: 'alone', x: range(9, i => i), y: range(9, () => 0.8), text: positions.map(p => p.split(' ')[0]), textposition: [...positions] },
      ],
      layout: base({ showlegend: true, yaxis: { range: [0, 3] }, xaxis: { range: [-1, 9] } }),
    },
    {
      name: 'scatter labels: out of range, `cliponaxis: false`',
      note: "fixed ranges: the first trace's labels and markers past the axes are hidden, and the second trace's markers too (same subplot); the `y2` trace's aren't",
      data: [
        { type: 'scatter', mode: 'lines+markers+text', name: 'unclipped', x: range(7, i => i - 1), y: [1, 2, 3, 4.5, 3, 2, 1], text: range(7, i => `p${i}`), textposition: 'top center', cliponaxis: false },
        { type: 'scatter', mode: 'markers', name: 'markers', x: range(7, i => i - 1), y: [0.5, 1, 4.2, 1, 0.5, 3, 4.1], marker: { size: 14 } },
        { type: 'scatter', mode: 'markers', name: 'y2', x: range(7, i => i - 1), y: [4.2, 3, 2, 1, 2, 3, 4.2], yaxis: 'y2', marker: { size: 14 } },
      ],
      layout: base({ showlegend: true, xaxis: { range: [0, 4.5] }, yaxis: { range: [0, 4] }, yaxis2: { overlaying: 'y', side: 'right', range: [0, 4] } }),
    },
    {
      name: 'scatter labels: legend samples, outlines, dates',
      note: 'text-only traces get an "Aa" in their first position and font; outlines: from a differing line color, #444 by default, capped at 5px in the legend; `texttemplate` with `%{x}` / `%{y:.0%}` on a date axis; a horizontal legend, so the plot\'s width (which sets the padded x range) doesn\'t depend on measured text',
      data: [
        { type: 'scatter', mode: 'text', name: 'top', x: months('2024-01', 6), y: [0.2, 0.4, 0.3, 0.5, 0.6, 0.4], texttemplate: '%{x}<br>%{y:.0%}', textposition: 'top center', textfont: { color: '#9467bd', family: 'Georgia, serif' } },
        { type: 'scatter', mode: 'text', name: 'bottom right', x: months('2024-01', 6), y: [0.1, 0.15, 0.1, 0.2, 0.25, 0.2], text: range(6, i => `b${i}`), textposition: ['bottom right', 'top left'] },
        { type: 'scatter', mode: 'lines+markers', name: 'line-colored outline', x: months('2024-01', 6), y: [0.7, 0.75, 0.8, 0.7, 0.85, 0.9], line: { color: '#2ca02c' }, marker: { color: '#ffffff', size: 10, line: { width: 2 } } },
        { type: 'scatter', mode: 'markers', name: 'thick outline', x: months('2024-01', 6), y: [0.55, 0.6, 0.65, 0.6, 0.7, 0.75], marker: { color: 'rgba(0, 0, 0, 0)', size: 14, line: { width: 8 } } },
      ],
      layout: base({ showlegend: true, legend: { orientation: 'h' }, xaxis: { type: 'date' }, yaxis: { range: [0, 1], tickformat: '.0%' } }),
    },
    {
      name: 'bubbles: per-point `marker.size` (hbt)',
      note: "`markers+text`, a diameter per point (hbt's NycBubbleChart): the big ones at the edges widen the ranges, a missing or zero size draws no marker, and labels sit inside; the legend draws the sizes' mean, bounded to 16",
      data: [
        { type: 'scatter', mode: 'markers+text', name: 'Transit', x: [2, 4, 6, 8, 10], y: [30, 52, 41, 64, 58], marker: { size: [12, 40, 22, 60, null], color: '#1f77b4', line: { width: 0 } }, text: ['12', '40', '22', '60', '—'], textposition: 'middle center', textfont: { size: 11, color: '#fff' } },
        { type: 'scatter', mode: 'markers+text', name: 'Car', x: [1, 3, 5, 7, 9], y: [12, 20, 0, 18, 26], marker: { size: [8, 0, 30, 16, 44], color: '#ff7f0e', line: { width: 0 } }, text: ['8', '0', '30', '16', '44'], textposition: 'top center', textfont: { size: 10 } },
      ],
      layout: base({ showlegend: true, legend: { orientation: 'h' } }),
    },
    {
      name: "bubbles: `sizemode: 'area'`, `sizeref`, `sizemin`",
      note: "areas scaled by plotly's suggested `sizeref` (2 · max / 40²: the largest 40px across), small ones held at `sizemin`; lines between the markers, and a diameter trace with `sizeref: 2`",
      data: [
        { type: 'scatter', mode: 'lines+markers', name: 'area', x: x10, y: x10.map(v => 10 + 3 * v), marker: { size: x10.map(v => v * v * 10), sizemode: 'area', sizeref: 2 * 1000 / 40 ** 2, sizemin: 4, color: '#2ca02c' } },
        { type: 'scatter', mode: 'markers', name: 'diameter / 2', x: x10, y: x10.map(v => 40 - 2 * v), marker: { size: x10.map(v => 6 * v), sizeref: 2, symbol: 'diamond', color: '#d62728', line: { width: 1, color: '#333' } } },
      ],
      layout: base({ showlegend: true, legend: { orientation: 'h' } }),
    },
  ]
}

function fillConfigs(): SvgConfig[] {
  const years = range(14, i => 2008 + i)
  const deaths = [590, 584, 556, 627, 589, 542, 556, 562, 604, 624, 563, 558, 586, 697]
  const homicides = [376, 320, 371, 379, 388, 402, 349, 353, 372, 324, 286, 264, 303, 305]
  const ratio = deaths.map((d, i) => d / homicides[i])
  // one closed shape per run of years: along the top, then back along the ratio (crashes' `ratioBand`)
  const runs = [[0, 4], [6, 13]]
  const band = { x: [] as (number | null)[], y: [] as (number | null)[] }
  for (const [a, b] of runs) {
    if (band.x.length) { band.x.push(null); band.y.push(null) }
    const idx = range(b - a + 1, k => a + k)
    for (const i of idx) { band.x.push(years[i]); band.y.push(Math.min(ratio[i] * 1.3, 3)) }
    for (const i of [...idx].reverse()) { band.x.push(years[i]); band.y.push(ratio[i]) }
  }
  const hours = range(48, i => new Date(Date.UTC(2026, 0, 4, i)).toISOString().slice(0, 16))
  const temp = walk(48, 7, 1.2, 70)
  const humid = walk(48, 11, 2, 40)
  const sigma = (avg: number[], k: number) => avg.map((v, i) => v + k * (1 + (i % 5) / 4))
  // awair: ±σ bands as a transparent lower line and a `tonexty` upper one, per run of data
  const bands = (avg: number[], color: string, yaxis?: 'y2'): Trace[] => [[0, 20], [26, 47]].flatMap(([a, b]) => [
    { type: 'scatter', mode: 'lines', x: hours.slice(a, b + 1), y: sigma(avg, -1).slice(a, b + 1), line: { color: 'transparent' }, showlegend: false, hoverinfo: 'skip', yaxis },
    { type: 'scatter', mode: 'lines', x: hours.slice(a, b + 1), y: sigma(avg, 1).slice(a, b + 1), fill: 'tonexty', fillcolor: `${color}33`, line: { color: 'transparent' }, showlegend: false, hoverinfo: 'skip', yaxis },
  ])
  const x8 = range(8, i => i + 1)
  const wave = (k: number) => x8.map(v => Math.round((3 + 2 * Math.sin(v / 1.3 + k)) * 100) / 100)
  return [
    {
      name: 'fill toself runs on y2 (crashes Homicides)',
      note: "`mode: 'none'`, one closed shape per run, `opacity: 0.18`, `hoverinfo: 'skip'`; its legend swatch has no line",
      data: [
        { type: 'bar', name: 'Car crash deaths', x: years, y: deaths, marker: { color: '#EF553B' } },
        { type: 'bar', name: 'Homicides', x: years, y: homicides, marker: { color: '#7f7fb0' } },
        { type: 'scatter', mode: 'none', name: 'Ratio range', x: band.x, y: band.y, yaxis: 'y2', fill: 'toself', fillcolor: '#444', opacity: 0.18, hoverinfo: 'skip' },
        { type: 'scatter', mode: 'lines+markers', name: 'Ratio', x: years, y: ratio, yaxis: 'y2', line: { color: '#333', width: 3 } },
      ],
      layout: base({ showlegend: true, yaxis2: { overlaying: 'y', side: 'right', range: [0, 4] } }),
    },
    {
      name: 'fill tonexty ±σ bands (awair)',
      note: 'transparent lower lines, `tonexty` upper ones in the color at 20%, two runs each, on both y axes; date x',
      data: [
        ...bands(temp, '#1f77b4'),
        ...bands(humid, '#ff7f0e', 'y2'),
        { type: 'scatter', mode: 'lines', name: 'Temp', x: hours, y: temp, line: { color: '#1f77b4' } },
        { type: 'scatter', mode: 'lines', name: 'Humidity', x: hours, y: humid, yaxis: 'y2', line: { color: '#ff7f0e' } },
      ],
      layout: base({ yaxis2: { overlaying: 'y', side: 'right' }, xaxis: { type: 'date' } }),
    },
    {
      name: 'fill tozeroy areas',
      note: 'markers on one (padded x), a dip below zero on the other; autorange to zero',
      data: [
        { type: 'scatter', mode: 'lines+markers', x: x8, y: wave(0), fill: 'tozeroy' },
        { type: 'scatter', mode: 'lines', x: x8, y: wave(2).map(v => v - 2), fill: 'tozeroy' },
      ],
      layout: base(),
    },
    {
      name: 'fill tozerox, tonextx',
      note: 'fills across, to x = 0 and then to the trace before; y tight',
      data: [
        { type: 'scatter', mode: 'lines', x: wave(1), y: x8, fill: 'tozerox' },
        { type: 'scatter', mode: 'lines', x: wave(1).map(v => v + 2), y: x8, fill: 'tonextx' },
      ],
      layout: base(),
    },
    {
      name: 'fill tonext ring, toself square',
      note: "a square closed on itself, and a smaller one inside it with `tonext`: the hole stays unfilled",
      data: [
        { type: 'scatter', mode: 'lines', x: [0, 8, 8, 0, 0], y: [0, 0, 8, 8, 0], fill: 'toself', hoveron: 'points' },
        { type: 'scatter', mode: 'lines', x: [2, 6, 6, 2, 2], y: [2, 2, 6, 6, 2], fill: 'tonext', hoveron: 'points' },
      ],
      layout: base(),
    },
    {
      name: 'fill tonexty chain, stacked by hand',
      note: 'each fills down to the one before; the first to zero (and only it reaches zero in autorange)',
      data: [0, 1, 2].map(k => ({ type: 'scatter', mode: 'lines', name: `L${k}`, x: x8, y: x8.map((_, i) => [3, 2, 4][k] * (k + 1) + wave(k)[i]), fill: 'tonexty' })),
      layout: base({ showlegend: true }),
    },
    {
      name: 'fill links past legendonly',
      note: 'the third trace links past the hidden second to the first',
      data: [
        { type: 'scatter', mode: 'lines', name: 'base', x: x8, y: wave(0) },
        { type: 'scatter', mode: 'lines', name: 'hidden', x: x8, y: wave(0).map(v => v + 6), visible: 'legendonly' },
        { type: 'scatter', mode: 'lines', name: 'linked', x: x8, y: wave(0).map(v => v + 2), fill: 'tonexty' },
      ],
      layout: base({ showlegend: true }),
    },
    {
      name: 'fill tonexty in its own zorder layer',
      note: 'links within a `zorder` layer: the second trace, alone in its layer, fills to zero',
      data: [
        { type: 'scatter', mode: 'lines', name: 'base', x: x8, y: wave(0) },
        { type: 'scatter', mode: 'lines', name: 'own layer', x: x8, y: wave(3).map(v => v + 5), fill: 'tonexty', zorder: 1 },
      ],
      layout: base({ showlegend: true }),
    },
    {
      name: 'fill legend swatches',
      note: 'fill under a line (raised 2px), alone (3px), under a dashed line with markers (not raised); default and explicit colors',
      data: [
        { type: 'scatter', mode: 'lines', name: 'line', x: x8, y: wave(0), fill: 'tozeroy' },
        { type: 'scatter', mode: 'none', name: 'none', x: x8, y: wave(1).map(v => v + 4), fill: 'tonexty' },
        { type: 'scatter', mode: 'lines+markers', name: 'markers', x: x8, y: wave(2).map(v => v + 8), fill: 'tonexty', fillcolor: 'rgba(200, 0, 100, 0.3)', line: { dash: 'dash' } },
        { type: 'scatter', mode: 'markers', name: 'marker color', x: x8, y: wave(3).map(v => v + 12), fill: 'tonexty', marker: { color: '#00cc96' } },
      ],
      layout: base({ showlegend: true }),
    },
    {
      name: 'fill steps, line color from the marker',
      note: "`line.shape: 'hv'` under `tozeroy`; the line (and fill) take a scalar `marker.color`",
      data: [{ type: 'scatter', mode: 'lines', x: x8, y: wave(0), fill: 'tozeroy', line: { shape: 'hv' }, marker: { color: '#ab63fa' } }],
      layout: base(),
    },
  ]
}

/** hbt's HistoryChart: people entering the Hub by mode, from irregular survey years to yearly ones. */
/** hbt's CrowdingChart: 2020's outliers in a band (a stacked `yaxis2`) above a break, each line drawn on both axes,
 *  the copies `hoverinfo: 'skip'`; a zigzag tear in the gap. */
export function crowding(): { data: Trace[], layout: Layout } {
  const years = range(15, i => 2010 + i)
  const series = [
    { name: 'Rail', y: [9.1, 9.0, 8.8, 8.6, 8.5, 8.4, 8.2, 8.0, 7.9, 7.8, 33, 14, 10.5, 9.6, 9.2], color: '#1f77b4' },
    { name: 'Bus', y: [7.5, 7.4, 7.3, 7.3, 7.2, 7.0, 6.9, 6.8, 6.7, 6.6, 26, 12.5, 9.1, 8.2, 7.9], color: '#ff7f0e' },
  ]
  const zigs = 40
  return {
    data: series.flatMap(({ name, y, color }): Trace[] => {
      const trace: Trace = { type: 'scatter', mode: 'lines+markers', name, x: years, y, line: { color, width: 2 }, marker: { color, size: 7 } }
      return [trace, { ...trace, yaxis: 'y2', showlegend: false, hoverinfo: 'skip' }]
    }),
    layout: {
      plot_bgcolor: '#f3f3f7',
      xaxis: { range: [2009.5, 2024.5], dtick: 2 },
      yaxis: { domain: [0, 0.5], range: [6, 11], dtick: 1, title: { text: 'Sq ft per rider' } },
      yaxis2: { domain: [0.6, 1], range: [12, 36], dtick: 6, anchor: 'x' },
      shapes: [{
        type: 'path', xref: 'paper', yref: 'paper', ysizemode: 'pixel', yanchor: 0.55,
        path: 'M 0,0 ' + range(zigs, i => `L ${(i + 1) / zigs},${i % 2 ? 2.5 : -2.5}`).join(' '),
        line: { color: '#444', width: 1 },
        opacity: 0.6,
      }],
    },
  }
}

export function hubHistory(groupnorm: '' | 'percent'): { data: Trace[], layout: Layout } {
  const years = [1956, 1960, 1963, 1968, 1971, 1975, 1977, 1980, 1982, 1984, 1986, 1988, 1990, ...range(16, i => 1992 + i)]
  const modes: [string, string, number, number][] = [
    ['Subway', '#1f77b4', 9, 1_900_000],
    ['Auto', '#ff7f0e', 13, 700_000],
    ['Bus', '#2ca02c', 17, 300_000],
    ['Rail', '#d62728', 21, 250_000],
  ]
  const series = modes.map(([name, color, seed, start]) => ({
    name, color,
    y: walk(years.length, seed, start / 8, start).map(v => Math.max(0, Math.round(v))),
  }))
  const totals = years.map((_, i) => series.reduce((s, t) => s + t.y[i], 0))
  const pct = groupnorm === 'percent'
  const at = (y: number) => totals[years.indexOf(y)]
  return {
    data: [
      ...series.map(({ name, color, y }): Trace => ({
        type: 'scatter', name, x: years, y, stackgroup: 'one', groupnorm, mode: 'lines',
        line: { color, width: 1 }, fillcolor: color,
        hovertemplate: pct ? `%{y:.1f}%<extra>${name}</extra>` : `%{y:,.0f}<extra>${name}</extra>`,
      })),
      {
        type: 'scatter', x: years, y: years.map(() => 0), mode: 'markers',
        marker: { symbol: 'line-ns', size: 6, line: { width: 1, color: '#444' } },
        hoverinfo: 'skip', showlegend: false, cliponaxis: false,
      },
    ],
    layout: base({
      margin: { l: 60, r: 15, t: 30, b: 70 },
      showlegend: true,
      legend: { orientation: 'h', x: 0, y: -0.15, yanchor: 'top' },
      hovermode: 'x unified',
      xaxis: { range: [years[0] - 1, years[years.length - 1] + 1] },
      yaxis: { tickformat: pct ? '.0f' : '~s', rangemode: 'tozero', ...pct ? { range: [0, 100] } : {} },
      // the spans between survey years, faded
      shapes: years.slice(1).flatMap((y, i) => y - years[i] > 1
        ? [{ type: 'rect' as const, xref: 'x' as const, yref: 'paper' as const, x0: years[i] + 0.5, x1: y - 0.5, y0: 0, y1: 1, fillcolor: '#fff', opacity: 0.4, line: { width: 0 }, layer: 'above' as const }]
        : []),
      annotations: pct ? [] : [[1956, 20, 'left'], [1990, 0, 'center'], [2007, -12, 'right']].map(([x, ax, xanchor]) => ({
        x: x as number, y: at(x as number), text: `${x}: ${(at(x as number) / 1e6).toFixed(2)}M`,
        showarrow: true, arrowhead: 0, ax: ax as number, ay: -30, xanchor: xanchor as 'left' | 'center' | 'right',
        font: { size: 11 }, bgcolor: 'rgba(255,255,255,0.8)',
      })),
    }),
  }
}

function stackConfigs(): SvgConfig[] {
  const x9 = range(9, i => i + 1)
  // traces missing some x (and one y): what each mode puts there
  const gappy = (stackgaps?: 'interpolate'): Trace[] => [
    { type: 'scatter', mode: 'lines+markers', name: 'A', x: x9.slice(0, 8), y: [3, 4, 2, null, 5, 4, 3, 4], stackgroup: 's', stackgaps },
    { type: 'scatter', mode: 'lines+markers', name: 'B', x: [2, 3, 5, 6, 9], y: [2, 3, 2, 1, 2], stackgroup: 's' },
    { type: 'scatter', mode: 'lines+markers', name: 'C', x: x9, y: [1, 1, 2, 2, 3, 3, 2, 2, 1], stackgroup: 's' },
  ]
  return [
    { name: 'stacked areas (hbt HistoryChart)', note: "4 stacked areas over irregular survey years, `line-ns` ticks at y = 0 (`cliponaxis: false`), faded gap spans, totals' notes; `x unified` hover", ...hubHistory('') },
    { name: 'stacked areas, `groupnorm: percent` (hbt)', note: "each year's total scaled to 100; y fixed at [0, 100]", ...hubHistory('percent') },
    {
      name: "stack gaps: 'infer zero'",
      note: 'B lacks x = 1, 4, 7, 8 and A lacks x = 9 (and a y at x = 4): 0 there, with markers',
      data: gappy(),
      layout: base({ showlegend: true }),
    },
    {
      name: "stack gaps: 'interpolate'",
      note: 'the same, along each line instead, without markers at the added points',
      data: gappy('interpolate'),
      layout: base({ showlegend: true }),
    },
    {
      name: 'two stacks, a legendonly member, an unstacked fill',
      note: "stacks 'a' (one member legendonly: out of the sums) and 'b' on their own; an unstacked `tonexty` after them fills to zero; `line-ew` markers in the legend",
      data: [
        { type: 'scatter', name: 'a1', x: x9, y: x9.map(v => v % 3 + 1), stackgroup: 'a' },
        { type: 'scatter', name: 'a2 (hidden)', x: x9, y: x9.map(() => 5), stackgroup: 'a', visible: 'legendonly' },
        { type: 'scatter', name: 'a3', x: x9, y: x9.map(v => (v * 7) % 4 + 1), stackgroup: 'a' },
        { type: 'scatter', name: 'b1', x: x9, y: x9.map(v => 10 + v % 2), stackgroup: 'b', fill: 'none', mode: 'lines' },
        { type: 'scatter', name: 'b2', x: x9, y: x9.map(() => 2), stackgroup: 'b' },
        { type: 'scatter', name: 'own fill', mode: 'lines+markers', x: x9, y: x9.map(v => 20 - v), fill: 'tonexty', marker: { symbol: 'line-ew', size: 10, line: { width: 2, color: '#9467bd' } } },
      ],
      layout: base({ showlegend: true }),
    },
  ]
}

function symbolConfigs(): SvgConfig[] {
  const symbols = ['circle', 'square', 'diamond', 'cross', 'x', 'triangle-up', 'triangle-down', 'triangle-left', 'triangle-right', 'star', 'line-ns', 'line-ew'] as const
  const x6 = range(6, i => i + 1)
  return [
    {
      name: 'marker symbols (hbt CrowdingChart)',
      note: "each symbol plotly's way, on lines+markers; outlines on every other; sizes 7 and 12; the legend's at its capped size",
      data: symbols.map((symbol, k): Trace => ({
        type: 'scatter', mode: 'lines+markers', name: symbol, x: x6, y: x6.map(v => k + (v % 2) * 0.4),
        marker: { symbol, size: k % 3 ? 7 : 12, ...k % 2 ? { line: { width: 1.5, color: '#333' } } : {} },
      })),
      layout: base({ showlegend: true, height: 420 }),
    },
  ]
}

function plotKitConfigs(): SvgConfig[] {
  const years = range(11, i => 2014 + i)
  const SERIES = [
    { name: 'Subway', color: '#4c78a8', values: range(11, i => 1_900_000 + 90_000 * ((i * 7) % 5) - (i === 6 ? 1_200_000 : 0)) },
    { name: 'Rail', color: '#f58518', values: range(11, i => i === 3 ? null : 310_000 + 8_000 * ((i * 3) % 7)) },
    { name: 'Bus', color: '#54a24b', values: range(11, i => 240_000 - 15_000 * i) },
  ]
  const kit = (name: string, note: string, opts: SeriesTracesOpts, width = W): SvgConfig => {
    const [plotWidth, plotHeight] = [width - 80, 260]
    const { traces, barmode, yaxis, uniformtext, annotations } = seriesTraces(years, SERIES, { plotWidth, plotHeight, ...opts })
    const { legend, marginB } = legendBelow({ names: SERIES.map(s => s.name), plotWidth, plotHeight })
    return {
      name: `seriesTraces: ${name}`,
      note,
      data: traces as Trace[],
      layout: { width, height: 10 + plotHeight + marginB, margin: { l: 60, r: 20, t: 10, b: marginB }, showlegend: true, barmode, yaxis, uniformtext, annotations, legend } as Layout,
    }
  }
  const bars = range(6, i => i + 1)
  const uniform = (name: string, note: string, uniformtext: Layout['uniformtext'], extra: Partial<Extract<Trace, { type: 'bar' }>> = {}): SvgConfig => ({
    name: `uniformtext ${name}`,
    note,
    data: [
      { type: 'bar', x: bars, y: [9, 1, 5, 0.4, 7, 3], text: ['9,000,000', '1', '5,000', '0.4', 'seven<br>lines', '3'], textfont: { size: 14 }, ...extra },
      { type: 'bar', x: bars, y: [3, 6, 0.8, 5, 2, 8], text: ['a longer label', '6', '0.8', '5', '2', '8'], textfont: { size: [9, 10, 11, 12, 13, 20] }, ...extra },
    ],
    layout: base({ barmode: 'stack', uniformtext }),
  })
  return [
    kit('stacked, labels inside', "`uniformtext: { mode: 'hide' }`: one size for all labels, those that don't fit at 8px hidden", { mode: 'stack', value: 'n', labels: 'in' }),
    kit('stacked %, narrow', 'shares, in bars too narrow for some labels', { mode: 'stack', value: 'pct', labels: 'in' }, 330),
    kit('stacked, totals above', 'one annotation per stack', { mode: 'stack', value: 'n', labels: 'out' }),
    kit('stacked, totals above, narrow', 'rotated annotations, in the room the y range leaves', { mode: 'stack', value: 'n', labels: 'out' }, 330),
    kit('stacked, labels inside, narrow', "labels turned 90° in bars they can't cross", { mode: 'stack', value: 'n', labels: 'in' }, 360),
    kit('stacked, totals above, very narrow', 'only the totals that clear the other bars and labels', { mode: 'stack', value: 'n', labels: 'out' }, 230),
    kit('grouped, labels above, rotated', 'outside labels turned to fit their bars, at full size', { mode: 'group', value: 'n', labels: 'out' }, 680),
    kit('grouped, labels above, narrow', 'only those that clear the other bars and labels', { mode: 'group', value: 'n', labels: 'out' }),
    kit('lines', 'bridging a missing year', { mode: 'lines', value: 'pct', pctOf: 'peak' }),
    uniform('hide', 'shrunk labels set the size of all; those under 8px are hidden', { mode: 'hide', minsize: 8 }, { textposition: 'inside' }),
    uniform('hide, auto position', '…with labels outside the top bars', { mode: 'hide', minsize: 8 }),
    uniform('show', 'labels under 8px are drawn at 8px, past their bars', { mode: 'show', minsize: 8 }, { textposition: 'inside' }),
    uniform('hide, nothing fits', "`minsize` over every label's size: fonts grow to it", { mode: 'hide', minsize: 60 }, { textposition: 'inside' }),
    uniform('without minsize', 'all as small as the smallest', { mode: 'hide' }, { textposition: 'inside' }),
    {
      name: 'annotations: textangle',
      note: 'boxes rotate about their centers; without a line, anchors apply to the rotated box; with one, to the box before it turns',
      data: [{ type: 'scatter', mode: 'lines+markers', x: years, y: SERIES[0].values }],
      layout: base({
        annotations: [
          ...[-90, -45, 30, 90, 180].map((textangle, i) => ({ x: 2015 + 2 * i, y: 2_300_000, text: `turned ${textangle}°`, showarrow: false, textangle, yanchor: 'bottom' as const, yshift: 4, bordercolor: '#246', borderwidth: 1, borderpad: 3, bgcolor: '#def' })),
          { xref: 'paper', yref: 'paper', x: 1, y: 0, text: 'two<br>lines, right', align: 'right', textangle: -90, showarrow: false },
          { x: 2016, y: 1_990_000, text: 'left of it', textangle: 60, showarrow: true, arrowhead: 0, ax: 30, ay: 60, xanchor: 'left', bordercolor: '#c33' },
          { x: 2020, y: 700_000, text: 'under it', textangle: -20, showarrow: true, arrowhead: 0, ax: -40, ay: -50, yanchor: 'top', standoff: 5, hovertext: 'a hover label' },
        ],
      }),
    },
  ]
}

/** Bar labels: every `textposition` × fit case, in the shapes path and crashes use. */
function barTextConfigs(): SvgConfig[] {
  const x8 = range(8, i => i + 1)
  const YEARS = range(8, i => 2016 + i)
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun']
  const stacks = [[120, 95, 60, 20, 4, 1, 0, 30], [40, 60, 12, 80, 30, 2, 50, 5], [15, 3, 70, 10, 44, 25, 9, 61]]
  return [
    {
      name: 'bar text default (auto)',
      note: "`textposition` defaults to `'auto'`: inside where it fits (as is, shrunk, or turned), else outside",
      data: [{ type: 'bar', x: x8, y: [50, 40, 30, 20, 10, 4, 1, 0], text: range(8, i => `label ${i}`) }],
      layout: base(),
    },
    {
      name: 'bar text auto, narrow bars turn',
      note: '24 narrow bars: tall ones turn their label 90°, short ones go outside',
      data: [{ type: 'bar', x: range(24, h => h), y: range(24, h => Math.round(300 + 280 * Math.sin((h - 6) / 3.8))), texttemplate: '%{y:,}' }],
      layout: base(),
    },
    {
      name: 'bar text from a template, empty texts',
      note: "`texttemplate: '%{text}'`: no label for `''`, and \"-\" past the end of `text`",
      data: [{ type: 'bar', x: x8, y: [50, 40, 30, 20, 10, 4, 1, 3], text: ['a', '', 'c', '', 'e', 0, 'g'], texttemplate: '%{text}', textposition: 'outside' }],
      layout: base(),
    },
    {
      name: 'bar text stacked inside (crashes per-year)',
      note: "FatalitiesPerYear: `texttemplate`, white, `'inside'`; thin segments shrink or drop their label",
      data: stacks.map((y, k) => ({ type: 'bar' as const, name: `T${k}`, x: YEARS, y, texttemplate: '%{y:,d}', textfont: { color: '#ffffff' }, textposition: 'inside' as const })),
      layout: base({ barmode: 'stack' }),
    },
    {
      name: 'bar text stacked inside, upright 9px (crashes CrashPlot)',
      note: '`textangle: 0`, `textfont.size` 9, contrast color per trace, text arrays with blanks',
      data: stacks.map((y, k) => ({ type: 'bar' as const, name: `T${k}`, x: YEARS, y, text: y.map(v => v > 9 ? `${v}k` : ''), textposition: 'inside' as const, textangle: 0, textfont: { size: 9, color: ['#111', '#fff', '#eee'][k] } })),
      layout: base({ barmode: 'stack' }),
    },
    {
      name: 'bar text stacked outside / auto',
      note: 'stacked: only the outmost bar labels outside; inner ones go inside',
      data: [
        { type: 'bar', x: x8, y: stacks[0], text: stacks[0].map(String), textposition: 'outside' },
        { type: 'bar', x: x8, y: stacks[1], text: stacks[1].map(String), textposition: 'auto' },
        { type: 'bar', x: x8, y: stacks[2], text: stacks[2].map(v => `n = ${v}`), textposition: 'outside' },
      ],
      layout: base({ barmode: 'stack' }),
    },
    {
      name: 'bar text relative, negatives outside',
      note: 'labels below negative bars',
      data: [
        { type: 'bar', x: x8, y: [5, -3, 8, -6, 2, -1, 4, -7], texttemplate: '%{y:+}', textposition: 'outside' },
        { type: 'bar', x: x8, y: [2, -4, -2, 3, 1, -2, -5, 2], texttemplate: '%{y:+}', textposition: 'outside' },
      ],
      layout: base({ barmode: 'relative' }),
    },
    {
      name: 'bar text outside, unconstrained, unclipped (path Hourly)',
      note: "`constraintext: 'none'`, `cliponaxis: false`, `%{y:.2s}`; the tallest bar's label overflows the plot area",
      data: [{ type: 'bar', x: range(12, h => h), y: range(12, h => 1200 + 950 * Math.sin(h / 2)), texttemplate: '%{y:.2s}', textposition: 'outside', textangle: 0, constraintext: 'none', cliponaxis: false, textfont: { size: 10 } }],
      layout: base({ yaxis: { range: [0, 2150] } }),
    },
    {
      name: 'bar text unclipped, some bars out of range',
      note: "`cliponaxis: false` hides the labels of bars whose position or end is outside the axes' ranges",
      data: [
        { type: 'bar', x: x8, y: [5, 12, 7, 3, 9, 11, 2, 6], text: range(8, i => `a${i}`), textposition: 'outside', cliponaxis: false },
        { type: 'bar', x: x8, y: [4, 6, 13, 8, 1, 7, 5, 3], text: range(8, i => `b${i}`), textposition: 'inside' },
      ],
      layout: base({ barmode: 'group', xaxis: { range: [1.8, 7.5] }, yaxis: { range: [0, 10] } }),
    },
    {
      name: 'bar text outside, constrained',
      note: 'labels wider than their bar shrink to its width',
      data: [{ type: 'bar', x: x8, y: [5, 12, 7, 3, 9, 11, 2, 6], text: range(8, i => `${'wide '.repeat(1 + i % 4)}label`), textposition: 'outside' }],
      layout: base(),
    },
    {
      name: 'bar text bold, active trace (crashes by-month)',
      note: 'FatalitiesByMonth with a trace active: `<b>` labels, `width: 0.25`, `zorder: 100`; the rest plain, with `textangle` etc. but no text',
      data: range(4, k => ({
        type: 'bar' as const,
        name: `'${20 + k}`,
        x: MONTHS,
        y: range(6, i => 30 + ((i * 7 + k * 11) % 25)),
        textangle: 0,
        constraintext: 'none' as const,
        cliponaxis: false,
        ...(k === 1
          ? { width: 0.25, zorder: 100, text: range(6, i => i === 2 ? '' : `<b>${30 + ((i * 7 + k * 11) % 25)}</b>`), textposition: 'outside' as const, textfont: { color: '#333', size: 14 } }
          : {}),
      })),
      layout: base({ barmode: 'group' }),
    },
    {
      name: 'bar text multi-line + mixed bold',
      note: '`<br>` and a `<b>` spanning it; inside (contrast color on light and dark bars) and outside',
      data: [
        { type: 'bar', x: [1, 2, 3], y: [8, 5, 1], text: ['one<br>two', 'a <b>bold<br>pair</b> z', 'x<br>y<br>z'], marker: { color: ['#222', '#fd6', '#888'] } },
      ],
      layout: base(),
    },
    {
      name: 'bar text horizontal',
      note: "`orientation: 'h'`: inside at the bar's end, outside past it; `%{x}`, `%{y}`, `%{label}`, `%{value}`",
      data: [
        { type: 'bar', orientation: 'h', y: ['Ames', 'Bath', 'Cary', 'Dover'], x: [1234, 800, 90, 12], texttemplate: '%{y}: %{x}' },
        { type: 'bar', orientation: 'h', y: ['Ames', 'Bath', 'Cary', 'Dover'], x: [600, 1500, 300, 40], texttemplate: '%{label} = %{value:.3s}', textposition: 'outside' },
      ],
      layout: base({ margin: { l: 80, r: 60, t: 20, b: 40 } }),
    },
    {
      name: 'bar text horizontal stacked',
      note: 'HarmonizationPage shape with labels',
      data: stacks.map((x, k) => ({ type: 'bar' as const, orientation: 'h' as const, name: `T${k}`, y: YEARS, x, text: x.map(String), textposition: 'inside' as const })),
      layout: base({ barmode: 'stack' }),
    },
    {
      name: 'bar text anchors + fixed angle',
      note: "`insidetextanchor: 'start'` / `'middle'`, `textangle` -90 and 30",
      data: [
        { type: 'bar', x: x8, y: range(8, i => 10 + i * 5), text: range(8, i => `s${i * 111}`), insidetextanchor: 'start', textposition: 'inside', textangle: -90 },
        { type: 'bar', x: x8, y: range(8, i => 50 - i * 5), text: range(8, i => `m${i * 111}`), insidetextanchor: 'middle', textposition: 'inside' },
        { type: 'bar', x: x8, y: range(8, i => 30 + (i % 3) * 8), text: range(8, i => `t${i}`), textposition: 'outside', textangle: 30 },
      ],
      layout: base({ barmode: 'group' }),
    },
    {
      name: 'bar text per-bar font, customdata, dates',
      note: '`textfont` color/size arrays (crashes highlights one year), `%{customdata[0]}`, `%{x|%b}`, null and zero bars',
      data: [{
        type: 'bar',
        x: ['2023-01-01', '2023-02-01', '2023-03-01', '2023-04-01', '2023-05-01', '2023-06-01'],
        y: [40, 55, 0, null, 47, 12],
        customdata: [['a'], ['b'], ['c'], ['d'], ['e'], ['f']],
        texttemplate: '%{x|%b}: %{customdata[0]}',
        textposition: 'outside',
        textfont: { color: ['#c00', '#0a0', '#00c', '#333', '#333', 'rgba(0, 0, 0, 0.4)'], size: [10, 12, 14, 12, 16, 12] },
      }],
      layout: base(),
    },
    {
      name: 'bar text, outlined + translucent bars',
      note: 'contrast color over a translucent fill; outlined zero-size bar',
      data: [{ type: 'bar', x: [1, 2, 3, 4], y: [5, 0, 3, 4], text: ['five', 'zero', 'three', 'four'], marker: { color: ['rgba(0, 0, 0, 0.2)', '#333', 'rgba(0, 0, 80, 0.8)', '#1f77b4'], line: { color: '#e00', width: 2 } } }],
      layout: base({ bargap: 0 }),
    },
    {
      name: 'zorder across bars and lines',
      note: 'a line under the bars (`zorder: -1`), one bar trace above everything',
      data: [
        { type: 'bar', name: 'top', x: x8, y: [5, 6, 7, 8, 7, 6, 5, 4], width: 0.3, zorder: 2 },
        { type: 'bar', name: 'base', x: x8, y: [7, 8, 5, 6, 9, 8, 4, 6] },
        { type: 'scatter', name: 'under', mode: 'lines', x: x8, y: [4, 5, 6, 5, 4, 5, 6, 5], zorder: -1, line: { width: 6 } },
        { type: 'scatter', name: 'over', mode: 'lines', x: x8, y: [3, 4, 5, 4, 3, 4, 5, 4], line: { width: 6 } },
      ],
      layout: base({ barmode: 'overlay' }),
    },
  ]
}

export const CONFIGS: SvgConfig[] = [
  // --- scatter -------------------------------------------------------------
  {
    name: 'scatter lines',
    note: 'one lines trace, numeric axes, default styling',
    data: [{ type: 'scatter', mode: 'lines', x: x10, y: [3, 7, 4, 9, 12, 8, 15, 11, 13, 18] }],
    layout: base(),
  },
  {
    name: 'scatter 3 traces default colors',
    note: 'colorway assignment, multi-trace autorange',
    data: [
      { type: 'scatter', mode: 'lines', x: x10, y: x10.map(v => v) },
      { type: 'scatter', mode: 'lines', x: x10, y: x10.map(v => v * 1.5) },
      { type: 'scatter', mode: 'lines', x: x10, y: x10.map(v => v * 0.5 + 2) },
    ],
    layout: base(),
  },
  {
    name: 'scatter markers',
    note: 'markers only: x padded by 5% + marker ppad',
    data: [{ type: 'scatter', mode: 'markers', x: [2, 4, 5, 9, 11, 14], y: [0.2, 0.9, 0.4, 0.75, 0.1, 0.55] }],
    layout: base(),
  },
  {
    name: 'scatter default mode (<20 pts)',
    note: 'no `mode`: lines+markers below 20 points',
    data: [{ type: 'scatter', x: x10, y: [5, 3, 6, 2, 7, 4, 8, 6, 9, 7] }],
    layout: base(),
  },
  {
    name: 'scatter default mode (≥20 pts)',
    note: 'no `mode`: lines-only at 20+ points',
    data: [{ type: 'scatter', x: range(40, i => i), y: walk(40, 7) }],
    layout: base(),
  },
  {
    name: 'scatter big markers',
    note: '`marker.size` 14 → larger ppad on both axes',
    data: [{ type: 'scatter', mode: 'lines+markers', x: [0, 1, 2, 3, 4], y: [10, 30, 20, 50, 40], marker: { size: 14, color: '#d62728' }, line: { color: '#555', width: 1 } }],
    layout: base(),
  },
  {
    name: 'partial autorange: a floor on y and y2 (awair)',
    note: "`autorange: 'max'` with `range: [400, null]`: the min stays at 400, the max autoranges (padded for the data's whole span, as plotly's `autorangeoptions.minallowed` replaces the min after)",
    data: [
      { type: 'scatter', mode: 'lines', x: x10, y: [520, 610, 580, 700, 860, 790, 640, 560, 600, 720] },
      { type: 'scatter', mode: 'lines', x: x10, y: [430, 470, 455, 520, 600, 560, 500, 480, 490, 540], yaxis: 'y2' },
    ],
    layout: base({ yaxis: { autorange: 'max', range: [400, null] }, yaxis2: { overlaying: 'y', side: 'right', autorange: 'max', range: [400, null] } }),
  },
  {
    name: 'partial autorange: implied by a null end',
    note: "no `autorange`: `range: [0, null]` autoranges the max, `[null, 30]` the min (plotly `getAutorangeDflt`)",
    data: [
      { type: 'scatter', mode: 'lines', x: x10, y: [3, 7, 4, 9, 12, 8, 15, 11, 13, 18] },
      { type: 'scatter', mode: 'lines', x: x10, y: [12, 14, 11, 16, 19, 15, 13, 17, 14, 12], yaxis: 'y2' },
    ],
    layout: base({ yaxis: { range: [0, null] }, yaxis2: { overlaying: 'y', side: 'right', range: [null, 30] } }),
  },
  {
    name: "partial autorange: `'max'` with a whole range",
    note: "`autorange: 'max'` with `range: [400, 600]` (no null end): plotly drops the range and autoranges both ends",
    data: [{ type: 'scatter', mode: 'lines', x: x10, y: [520, 610, 580, 700, 860, 790, 640, 560, 600, 720] }],
    layout: base({ yaxis: { autorange: 'max', range: [400, 600] } }),
  },
  {
    name: 'log axes: an error curve (apvd)',
    note: "apvd's `ErrorPlot`: log x and y; y's powers of 10 (`dtick: 1`) as `10<sup>p</sup>` (`exponentformat: 'power'`, at 1¼ size), with minor gridlines at every digit (`minor: { dtick: 'D1' }`); error on an overlaid log `y2`, its grids clear; lines at steps on the log x are shapes in data units (plotly `shapePositionToRange`)",
    data: [
      { type: 'scatter', mode: 'lines', name: 'loss', x: logSteps, y: logSteps.map(s => 4 * s ** -0.8 + 0.002) },
      { type: 'scatter', mode: 'lines', name: 'error', x: logSteps, y: logSteps.map(s => 1.5 * s ** -0.6 + 0.004), yaxis: 'y2' },
    ],
    layout: base({
      hovermode: 'x',
      margin: { ...MARGIN, r: 60 },
      showlegend: true,
      legend: { x: 0.01, y: 0.99, bgcolor: 'rgba(0,0,0,0)' },
      xaxis: { type: 'log', rangemode: 'tozero', title: { text: 'Step' }, gridcolor: '#ccc', linecolor: '#aaa' },
      yaxis: { type: 'log', dtick: 1, exponentformat: 'power', title: { text: 'Loss' }, minor: { dtick: 'D1', gridcolor: '#e8e8e8', gridwidth: 1 }, gridcolor: '#ccc', linecolor: '#aaa' },
      yaxis2: { type: 'log', dtick: 1, exponentformat: 'power', title: { text: 'Error' }, minor: { dtick: 'D1', gridcolor: 'rgba(0,0,0,0)' }, overlaying: 'y', side: 'right', gridcolor: 'rgba(0,0,0,0)', linecolor: '#aaa' },
      shapes: [50, 400].map(x => ({ type: 'line', x0: x, x1: x, xref: 'x', y0: 0, y1: 1, yref: 'paper', line: { color: 'rgba(0, 150, 0, 0.25)', width: 2 } })),
    }),
  },
  {
    name: 'minor ticks and gridlines, defaults',
    note: "`minor: { ticks: 'outside', showgrid: true }` on both axes: 5 per major interval (fitted to divide it), ticks 0.6× the major ones' length, gridlines 67% of the way from the grid color to the background, under the major grid; none where there's a major tick",
    data: [{ type: 'scatter', mode: 'lines', x: x10, y: [3, 5, 4, 8, 12, 10, 15, 14, 18, 21] }],
    layout: base({
      xaxis: { ticks: 'outside', minor: { ticks: 'outside', showgrid: true } },
      yaxis: { ticks: 'outside', minor: { ticks: 'outside', showgrid: true } },
    }),
  },
  {
    name: 'minor ticks and gridlines, styled; dashed grids',
    note: "minor `ticklen` / `tickwidth` / `tickcolor` (which draw its ticks), `gridcolor` / `gridwidth` / `griddash`; the major grid's `griddash`; x's minor `nticks: 3` (2s don't divide 5s: 2.5s instead)",
    data: [{ type: 'scatter', mode: 'lines', x: [0, 30], y: [0, 9] }],
    layout: base({
      xaxis: { dtick: 5, griddash: 'dash', minor: { nticks: 3, ticklen: 6, tickwidth: 2, tickcolor: '#c33', gridcolor: '#fcc', griddash: 'dot' } },
      yaxis: { gridwidth: 2, minor: { dtick: 0.5, gridwidth: 0.5, ticklen: 4 } },
    }),
  },
  {
    name: 'minor ticks without major ticks or grid',
    note: "major `ticks: ''` and `showgrid: false`: the minor ticks' defaults are plotly's own (3px, #444), and the minor grid mixes black with the background",
    data: [{ type: 'scatter', mode: 'lines', x: x10, y: [3, 5, 4, 8, 12, 10, 15, 14, 18, 21] }],
    layout: base({
      xaxis: { showgrid: false, minor: { ticks: 'outside', showgrid: true } },
      yaxis: { showgrid: false, zeroline: false, minor: { tickcolor: '#06c', tickvals: [2.5, 7.5, 12.5, 17.5] } },
    }),
  },
  {
    name: 'minor ticks on a date x: quarters under years',
    note: "auto minor ticks fitted to months (`'M3'` under `'M12'`)",
    data: [{ type: 'scatter', mode: 'lines', x: days('2019-01-01', 60, 30), y: range(60, i => 10 + 5 * Math.sin(i / 6)) }],
    layout: base({ xaxis: { ticks: 'outside', minor: { ticks: 'outside', showgrid: true } } }),
  },
  {
    name: "exponentformat 'power': superscripts on a linear y and a log x (automargin)",
    note: "`×10<sup>6</sup>` on y; `10<sup>−2</sup>` on x, at 1¼ size; the y labels' width, superscripts (70% size, raised) included, sets the left margin",
    data: [{ type: 'scatter', mode: 'lines', x: [0.01, 0.1, 1, 10, 100, 1000], y: [1.2e6, 2.5e6, 2.1e6, 3.8e6, 3.1e6, 4.4e6] }],
    layout: base({ margin: { ...MARGIN, l: 10 }, xaxis: { type: 'log', exponentformat: 'power' }, yaxis: { exponentformat: 'power', automargin: true } }),
  },
  {
    name: 'log y: every digit (D1), and 2s and 5s on an overlaid y2 (D2)',
    note: "small digits at ¾ size between the powers of 10, which move aside on `D1` (plotly `formatLog`); `y2` on the right; prefix / suffix only on the powers",
    data: [
      { type: 'scatter', mode: 'lines+markers', x: x10, y: [3, 5, 9, 14, 22, 35, 48, 70, 95, 120] },
      { type: 'scatter', mode: 'lines', x: x10, y: [0.5, 0.9, 2, 3, 6, 9, 15, 22, 31, 40], yaxis: 'y2' },
    ],
    layout: base({ margin: { ...MARGIN, r: 60 }, yaxis: { type: 'log', ticksuffix: ' ms' }, yaxis2: { type: 'log', overlaying: 'y', side: 'right', tickprefix: '~' } }),
  },
  {
    name: 'histogram: automatic bins',
    note: "plotly's `autoBin`: a size from the spread (2σ over n^0.4, rounded to a tick spacing), the edges shifted off the data; no gaps between the bars",
    data: [{ type: 'histogram', x: samples(500, 7, 50, 12) }],
    layout: base(),
  },
  {
    name: "histogram of millions in 250k bins, on a log y (tomat's voxel counts)",
    note: '`xbins: { start: 0, end: 25e6, size: 250e3 }`: 100 bins, most empty, the data skewed toward 0',
    data: [{ type: 'histogram', x: nVoxels, xbins: { start: 0, end: 25e6, size: 250e3 }, marker: { color: '#a63d40' } }],
    layout: base({ yaxis: { type: 'log' } }),
  },
  {
    name: 'histogram of whole numbers, automatic bins',
    note: "whole numbers: plotly's automatic bins start half a unit below a tick, so each number sits mid-bin",
    data: [{ type: 'histogram', x: atomCounts }],
    layout: base(),
  },
  {
    name: 'histograms stacked, sharing bins; `nbinsx`',
    note: 'outside overlay mode, histograms on one pair of axes share bins: fitted to both traces\' data, aiming for the first `nbinsx`; empty bins at the ends dropped per trace',
    data: [
      { type: 'histogram', x: samples(300, 11, 40, 8), nbinsx: 8 },
      { type: 'histogram', x: samples(200, 23, 60, 10) },
    ],
    layout: base({ barmode: 'stack' }),
  },
  {
    name: 'histograms overlaid: explicit `xbins`, `histnorm`, opacity',
    note: "overlaid histograms bin alone: the first's `xbins`, the second's fitted; `histnorm: 'probability'`",
    data: [
      { type: 'histogram', x: samples(400, 5, 0, 1), xbins: { start: -4, end: 4, size: 0.5 }, histnorm: 'probability', opacity: 0.6 },
      { type: 'histogram', x: samples(400, 9, 1, 1.5), histnorm: 'probability', opacity: 0.6 },
    ],
    layout: base({ barmode: 'overlay' }),
  },
  {
    name: "histogram of whole numbers in unit bins, on a log y (tomat's atom counts)",
    note: '`xbins: { start: 0, size: 1 }`; counts on a log y, where bars run from off the bottom',
    data: [{ type: 'histogram', x: atomCounts, xbins: { start: 0, end: Math.max(...atomCounts) + 2, size: 1 }, marker: { color: '#3b6a9e' } }],
    layout: base({ yaxis: { type: 'log' } }),
  },
  {
    name: 'histogram labels: `texttemplate` outside, `text` by bin inside',
    note: "bar labels by bin, from the first nonempty one: `%{label}` is the bin's center, `%{value}` its count",
    data: [
      { type: 'histogram', x: samples(150, 41, 30, 6), xbins: { size: 5 }, texttemplate: '%{value}', textposition: 'outside' },
      { type: 'histogram', x: samples(150, 43, 45, 6), xbins: { size: 5 }, text: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], textposition: 'inside' },
    ],
    layout: base({ barmode: 'overlay' }),
  },
  {
    name: "horizontal histograms: `histfunc: 'avg'` and `'max'`, grouped",
    note: "the bins along y (`orientation: 'h'`), each bar the mean (or max) of its data's x; grouped, so with gaps",
    data: [
      { type: 'histogram', orientation: 'h', y: samples(200, 3, 5, 2), x: samples(200, 4, 10, 3), histfunc: 'avg' },
      { type: 'histogram', orientation: 'h', y: samples(200, 3, 5, 2), x: samples(200, 4, 10, 3), histfunc: 'max' },
    ],
    layout: base(),
  },
  {
    name: "cumulative histograms: increasing, and decreasing by halves",
    note: "`cumulative: { enabled: true }`; the second `direction: 'decreasing', currentbin: 'half'` (and `histnorm: 'percent'`), overlaid",
    data: [
      { type: 'histogram', x: samples(300, 17, 20, 5), cumulative: { enabled: true }, histnorm: 'percent', opacity: 0.5 },
      { type: 'histogram', x: samples(300, 17, 20, 5), cumulative: { enabled: true, direction: 'decreasing', currentbin: 'half' }, histnorm: 'percent', opacity: 0.5 },
    ],
    layout: base({ barmode: 'overlay' }),
  },
  {
    name: "scattergl: 5,000 markers on a log y (tomat's atoms vs voxels)",
    note: 'drawn on a canvas over the plot (plotly: WebGL), each marker at 0.35 opacity over the others',
    data: [{
      type: 'scattergl',
      mode: 'markers',
      x: glAtoms,
      y: glVoxels,
      marker: { color: '#7d3c98', size: 3, opacity: 0.35 },
      text: glIds,
      hovertemplate: '%{text}<br>n_atoms = %{x}<br>n_voxels = %{y:,}<extra></extra>',
    }],
    layout: base({ yaxis: { type: 'log' } }),
  },
  {
    name: 'scattergl lines: dashes, a gap, trace opacity; legend',
    note: "WebGL dashes scale with the line's width (`'dash'`: 4w on, w off); a gap breaks the line unless `connectgaps`; markers at the trace's opacity times their own",
    data: [
      { type: 'scattergl', name: 'dashed', x: range(40, i => i), y: walk(40, 3), line: { dash: 'dash', width: 3 } },
      { type: 'scattergl', name: 'gap', mode: 'lines+markers', x: range(40, i => i), y: walk(40, 5).map((v, i) => i === 17 ? null : v + 20), opacity: 0.6, marker: { size: 8, opacity: 0.7 } },
      { type: 'scattergl', name: 'connected', mode: 'lines', x: range(40, i => i), y: walk(40, 7).map((v, i) => i === 25 ? null : v - 20), connectgaps: true, line: { dash: 'dashdot', shape: 'hv' } },
    ],
    layout: base({ showlegend: true }),
  },
  {
    name: 'scattergl over SVG traces: bars, a scatter',
    note: "plotly's WebGL canvas sits over its SVG traces, whatever their order or `zorder`",
    data: [
      { type: 'scattergl', mode: 'markers', x: x10, y: x10.map(v => (v * 7) % 11 + 2), marker: { size: 16, color: '#2ca02c' } },
      { type: 'bar', x: x10, y: x10.map(v => 12 - v), marker: { color: '#1f77b4' }, zorder: 2 },
      { type: 'scatter', mode: 'markers', x: x10, y: x10.map(v => (v * 3) % 10 + 1), marker: { size: 20, color: '#d62728' } },
    ],
    layout: base(),
  },
  {
    name: 'scattergl bubbles and symbols, on y2',
    note: 'sizes per point (`sizeref`, `sizemin`), a symbol and outline, on a second y axis',
    data: [
      { type: 'scatter', x: x10, y: x10.map(v => v * 10) },
      { type: 'scattergl', mode: 'markers', x: x10, y: x10.map(v => (v * 5) % 9), yaxis: 'y2', marker: { size: x10.map(v => v * 8), sizeref: 2, sizemin: 4, symbol: 'diamond', color: '#9467bd', line: { width: 1.5, color: '#333' } } },
    ],
    layout: base({ yaxis2: { overlaying: 'y', side: 'right' } }),
  },
  {
    name: 'scattergl, 100,000 points: pads by the marker diameter',
    note: "from 1e5 points plotly's WebGL autorange pads by the markers' diameter (10px), not calcMarkerSize's 10 / 1.6",
    data: [{ type: 'scattergl', mode: 'markers', x: range(100_000, i => i), y: range(100_000, i => Math.sin(i / 5000) * 100 + (i % 97)), marker: { size: 10, opacity: 0.2 } }],
    layout: base(),
  },
  {
    name: 'bars on a log y: zeros, a stack, labels',
    note: "sizes add up in data units, then log (plotly's): bars from zero run off the bottom, a zero bar is blank, and autorange leaves zero out; outside labels over the stack",
    data: [
      { type: 'bar', x: x10.slice(0, 6), y: [3, 0, 120, 45, 2000, 8] },
      { type: 'bar', x: x10.slice(0, 6), y: [10, 5, 30, 0, 500, 90], text: ['10', '5', '30', '0', '500', '90'], textposition: 'outside' },
    ],
    layout: base({ barmode: 'stack', yaxis: { type: 'log' } }),
  },
  {
    name: 'horizontal bars on a log x, labels inside and out',
    note: "`textposition: 'auto'`: labels inside the long bars, outside the short ones; a bar below 1 starts left of the axis",
    data: [{ type: 'bar', orientation: 'h', y: ['a', 'b', 'c', 'd'], x: [0.5, 30, 2e4, 7], text: ['0.5', '30', '20k', '7'], textposition: 'auto' }],
    layout: base({ xaxis: { type: 'log' } }),
  },
  {
    name: 'log x: every digit (D1), the powers moved aside',
    note: "`dtick: 'D1'` on x: the powers of 10 drop half a line and step right, past the 9s (plotly `formatLog`)",
    data: [{ type: 'scatter', mode: 'lines', x: [1, 2, 5, 10, 20, 50, 100], y: [1, 3, 2, 5, 4, 6, 5] }],
    layout: base({ xaxis: { type: 'log', dtick: 'D1' } }),
  },
  {
    name: 'log x reversed: every digit (D1)',
    note: "reversed (`range: [2, 0]`, log10 units): the powers step left instead",
    data: [{ type: 'scatter', mode: 'lines', x: [1, 2, 5, 10, 20, 50, 100], y: [1, 3, 2, 5, 4, 6, 5] }],
    layout: base({ xaxis: { type: 'log', dtick: 'D1', range: [2, 0] } }),
  },
  {
    name: 'log y under a decade (L ticks)',
    note: "a span under a decade: ticks evenly spaced in data units (`'L<f>'`), labeled in full; `tickprefix` on all",
    data: [{ type: 'scatter', mode: 'lines+markers', x: x10, y: [210, 260, 240, 330, 410, 380, 470, 520, 610, 690] }],
    layout: base({ yaxis: { type: 'log', tickprefix: '$' } }),
  },
  {
    name: 'log: shapes in data units, annotations in log10 units',
    note: "as plotly: a rect from x = 10 to 100 (data), an annotation at x = 1.5 (log10: ≈31.6) with a line to the point",
    data: [{ type: 'scatter', mode: 'lines', x: [1, 3, 10, 30, 100, 300, 1000], y: [2, 8, 30, 90, 400, 900, 3000] }],
    layout: base({
      xaxis: { type: 'log' },
      yaxis: { type: 'log' },
      shapes: [{ type: 'rect', x0: 10, x1: 100, xref: 'x', y0: 0, y1: 1, yref: 'paper', fillcolor: 'rgba(31, 119, 180, 0.15)', line: { width: 0 } }],
      annotations: [{ x: 1.5, y: 2, xref: 'x', yref: 'y', text: 'here', showarrow: true, arrowhead: 0 }],
    }),
  },
  {
    name: 'log y: a fill to zero runs off the plot',
    note: "`fill: 'tozeroy'` on a log y: plotly puts zero 10 range lengths below the middle (`LOG_CLIP`)",
    data: [{ type: 'scatter', mode: 'lines', fill: 'tozeroy', x: x10, y: [3, 7, 4, 9, 12, 8, 15, 11, 13, 18] }],
    layout: base({ yaxis: { type: 'log' } }),
  },
  {
    name: 'log y: data at zero or below',
    note: "points at or below zero aren't drawn: a gap here; plotly runs the line far off the plot to them (`line_points` `LOG_CLIP`), and leaves them out of the autorange",
    data: [{ type: 'scatter', mode: 'lines+markers', x: x10, y: [3, 7, 0, 9, 12, -4, 15, 11, 13, 18] }],
    layout: base({ yaxis: { type: 'log' } }),
  },
  {
    name: 'scatter gaps',
    note: 'null ys split the line; markers skip nulls',
    data: [{ type: 'scatter', mode: 'lines+markers', x: range(12, i => i), y: [4, 6, null, 5, 7, 9, null, null, 8, 6, 7, 5] }],
    layout: base(),
  },
  {
    name: 'scatter gaps connectgaps',
    note: '`connectgaps: true` bridges nulls',
    data: [{ type: 'scatter', mode: 'lines', connectgaps: true, x: range(12, i => i), y: [4, 6, null, 5, 7, 9, null, null, 8, 6, 7, 5] }],
    layout: base(),
  },
  {
    name: 'scatter gap edges + isolated point',
    note: 'leading/trailing nulls, a 1-point segment, null x',
    data: [{ type: 'scatter', mode: 'lines', x: [0, 1, 2, 3, 4, 5, null, 7, 8, 9], y: [null, 2, 3, null, 5, null, 4, 6, 5, null] }],
    layout: base(),
  },
  {
    name: 'scatter dashes + widths',
    note: '`line.dash` dot/dash/longdash/dashdot, widths 1–4',
    data: [
      { type: 'scatter', mode: 'lines', x: x10, y: x10.map(v => v), line: { dash: 'dot', width: 1 } },
      { type: 'scatter', mode: 'lines', x: x10, y: x10.map(v => v + 2), line: { dash: 'dash', width: 2 } },
      { type: 'scatter', mode: 'lines', x: x10, y: x10.map(v => v + 4), line: { dash: 'longdash', width: 3 } },
      { type: 'scatter', mode: 'lines', x: x10, y: x10.map(v => v + 6), line: { dash: 'dashdot', width: 4 } },
    ],
    layout: base(),
  },
  {
    name: 'scatter visible false / legendonly',
    note: 'hidden traces excluded from marks + autorange; `visible:false` skips a colorway slot',
    data: [
      { type: 'scatter', mode: 'lines', x: x10, y: x10.map(v => v) },
      { type: 'scatter', mode: 'lines', visible: false, x: x10, y: x10.map(v => v * 10) },
      { type: 'scatter', mode: 'lines', visible: 'legendonly', x: x10, y: x10.map(v => -v * 10) },
      { type: 'scatter', mode: 'lines', x: x10, y: x10.map(v => 12 - v) },
    ],
    layout: base(),
  },
  {
    name: 'scatter date x daily + markers',
    note: 'date axis autorange with marker padding (fractional-ms range round trip)',
    data: [{ type: 'scatter', mode: 'lines+markers', x: days('2024-01-01', 18), y: walk(18, 3), marker: { size: 5 } }],
    layout: base(),
  },
  {
    name: 'scatter date x 2 years lines',
    note: 'path-style date line, two traces, tozero + .0% ticks',
    data: [
      { type: 'scatter', mode: 'lines', x: days('2023-01-01', 700), y: range(700, i => 0.6 + 0.3 * Math.sin(i / 40)) },
      { type: 'scatter', mode: 'lines', x: days('2023-01-01', 700), y: range(700, i => 0.9 + 0.2 * Math.cos(i / 55)), line: { color: '#888', dash: 'dash', width: 1 } },
    ],
    layout: base({ yaxis: { rangemode: 'tozero', tickformat: '.0%' } }),
  },
  {
    name: 'scatter explicit + reversed ranges',
    note: 'explicit x range clipping data; reversed y range',
    data: [{ type: 'scatter', mode: 'lines+markers', x: x10, y: [3, 7, 4, 9, 12, 8, 15, 11, 13, 18] }],
    layout: base({ xaxis: { range: [2.5, 8.5] }, yaxis: { range: [20, 0] } }),
  },
  {
    name: 'axis styling',
    note: 'showline/linecolor/linewidth, outside ticks, ticklen/tickwidth/tickcolor, tickfont, grid/zeroline colors+widths, titles',
    data: [{ type: 'scatter', mode: 'lines', x: range(11, i => i - 5), y: range(11, i => (i - 5) ** 2 - 8) }],
    layout: base({
      margin: { l: 70, r: 20, t: 20, b: 60 },
      xaxis: { showline: true, linecolor: '#333', linewidth: 2, ticks: 'outside', ticklen: 8, tickwidth: 2, tickcolor: '#900', tickfont: { size: 14 }, gridcolor: '#cde', gridwidth: 2, zerolinecolor: '#f60', zerolinewidth: 3, title: { text: 'x value' } },
      yaxis: { showline: true, ticks: 'outside', gridcolor: '#eee', zerolinecolor: '#06f', title: { text: 'x² − 8' } },
    }),
  },
  {
    name: 'axis hidden grid/labels',
    note: '`showgrid:false`, `zeroline:false`, `showticklabels:false`',
    data: [{ type: 'scatter', mode: 'lines', x: range(11, i => i - 5), y: range(11, i => i - 3) }],
    layout: base({ xaxis: { showgrid: false, showticklabels: false }, yaxis: { zeroline: false } }),
  },
  {
    name: 'custom backgrounds',
    note: '`plot_bgcolor`/`paper_bgcolor` change the default grid color (tinycolor mix)',
    data: [{ type: 'scatter', mode: 'lines', x: x10, y: [3, 7, 4, 9, 12, 8, 15, 11, 13, 18] }],
    layout: base({ plot_bgcolor: '#f3f0e8', paper_bgcolor: '#fafafa' }),
  },
  {
    name: 'array ticks multi-line',
    note: '`tickvals`/`ticktext` with `<br>` labels (x) and multi-line y labels',
    data: [{ type: 'scatter', mode: 'lines+markers', x: [0, 1, 2, 3], y: [10, 25, 18, 30] }],
    layout: base({
      xaxis: { tickvals: [0, 1, 2, 3], ticktext: ['Q1<br>2024', 'Q2<br>2024', 'Q3<br>2024', 'Q4<br>2024'] },
      yaxis: { tickvals: [10, 20, 30], ticktext: ['ten', 'twenty<br>(20)', 'thirty'] },
    }),
  },
  {
    name: 'default margins + transparent bgs',
    note: "plotly's default margins (80/80/100/80), transparent paper/plot (consumer theming), `showline` without ticks",
    data: [{ type: 'scatter', mode: 'lines', x: x10, y: [3, 7, 4, 9, 12, 8, 15, 11, 13, 18] }],
    layout: { width: W, height: H, showlegend: false, paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)', xaxis: { showline: true }, yaxis: { showline: true, linecolor: '#999' } },
  },
  {
    name: 'multi-line titles',
    note: 'axis titles with `<br>`, custom title font size',
    data: [{ type: 'scatter', mode: 'lines', x: x10, y: x10.map(v => v * v) }],
    layout: base({
      margin: { l: 90, r: 20, t: 20, b: 80 },
      xaxis: { title: { text: 'first line<br>second line' } },
      yaxis: { title: { text: 'y title<br>(units)', font: { size: 11 } } },
    }),
  },
  // --- bars ----------------------------------------------------------------
  {
    name: 'bar single',
    note: 'vertical bars, implicit tozero, no x grid (bar position axis)',
    data: [{ type: 'bar', x: [1, 2, 3, 4, 5], y: [120, 340, 275, 90, 410] }],
    layout: base(),
  },
  {
    name: 'bar grouped 3 traces (crashes)',
    note: 'FatalitiesByMonth shape: one trace per year, `barmode:group`, month ticks',
    data: [2022, 2023, 2024].map((yr, k) => ({
      type: 'bar' as const,
      x: range(12, i => i + 1),
      y: walk(12, yr, 8, 12 + 3 * k).map(v => Math.max(1, Math.round(v))),
    })),
    layout: base({ barmode: 'group', xaxis: { tickvals: range(12, i => i + 1), ticktext: ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'] } }),
  },
  {
    name: 'bar grouped gaps',
    note: '`bargap` 0.35 + `bargroupgap` 0.15',
    data: [
      { type: 'bar', x: [1, 2, 3, 4], y: [5, 8, 6, 9] },
      { type: 'bar', x: [1, 2, 3, 4], y: [3, 6, 7, 4] },
    ],
    layout: base({ barmode: 'group', bargap: 0.35, bargroupgap: 0.15 }),
  },
  {
    name: 'bar stacked 3 traces',
    note: '`barmode:stack`, stacked extents + min-dtick forcing (fork semantics)',
    data: [
      { type: 'bar', x: [1, 2, 3, 4, 5, 6], y: [4, 6, 3, 7, 5, 8] },
      { type: 'bar', x: [1, 2, 3, 4, 5, 6], y: [2, 3, 5, 2, 4, 3] },
      { type: 'bar', x: [1, 2, 3, 4, 5, 6], y: [1, 2, 1, 3, 2, 2] },
    ],
    layout: base({ barmode: 'stack' }),
  },
  {
    name: 'bar overlay mirrored ± (path)',
    note: 'EntriesVsExits shape: `barmode:overlay`, positive + negative traces, symmetric range',
    data: [
      { type: 'bar', x: range(8, i => i), y: [5, 7, 6, 9, 8, 6, 7, 5], marker: { color: 'rgba(31, 119, 180, 0.7)' } },
      { type: 'bar', x: range(8, i => i), y: [-4, -6, -7, -8, -6, -7, -5, -4], marker: { color: 'rgba(255, 127, 14, 0.7)' } },
    ],
    layout: base({ barmode: 'overlay', yaxis: { range: [-10, 10], zerolinecolor: '#666' } }),
  },
  {
    name: 'bar relative + lines (path)',
    note: 'RidesPlot shape: `barmode:relative` with mixed-sign stacks on a monthly date axis, line overlays, `M3` ticks',
    data: [
      { type: 'bar', x: months('2022-01', 24), y: walk(24, 11, 30, 80) },
      { type: 'bar', x: months('2022-01', 24), y: walk(24, 12, 20, 40) },
      { type: 'bar', x: months('2022-01', 24), y: walk(24, 13, 25, -30) },
      { type: 'scatter', mode: 'lines', x: months('2022-01', 24), y: walk(24, 14, 25, 110), line: { color: '#222', width: 2 } },
    ],
    layout: base({ barmode: 'relative', xaxis: { dtick: 'M3', tickformat: "%b '%y" } }),
  },
  {
    name: 'bar stacked date width ms (ctbk)',
    note: 'YmrgtbChart shape: stacked monthly bars, `width` in ms, `bargap:0`, 1px white `marker.line` (pixel snapping)',
    data: ['#4c78a8', '#f58518', '#54a24b'].map((color, k) => ({
      type: 'bar' as const,
      x: months('2021-06', 30),
      y: walk(30, 21 + k, 40, 100 + 30 * k).map(v => Math.max(5, v)),
      width: MONTH_MS * 0.9,
      marker: { color, line: { color: '#fff', width: 1 } },
    })),
    layout: base({ barmode: 'stack', bargap: 0 }),
  },
  {
    name: 'bar stacked weekly date (min-dtick)',
    note: 'stacked weekly bars (Wednesdays) on a date axis: the fork forces weekly ticks at the first bar, not on Sundays',
    data: [
      { type: 'bar', x: days('2024-01-03', 6, 7), y: walk(6, 31, 10, 30) },
      { type: 'bar', x: days('2024-01-03', 6, 7), y: walk(6, 32, 10, 20) },
    ],
    layout: base({ barmode: 'stack' }),
  },
  {
    name: 'bar horizontal stacked',
    note: '`orientation:h`, stacked; y is the position axis (no y grid)',
    data: [
      { type: 'bar', orientation: 'h', y: [1, 2, 3, 4], x: [20, 35, 15, 40] },
      { type: 'bar', orientation: 'h', y: [1, 2, 3, 4], x: [10, 5, 20, 12] },
    ],
    layout: base({ barmode: 'stack', margin: { l: 60, r: 20, t: 20, b: 50 } }),
  },
  {
    name: 'bar horizontal grouped',
    note: '`orientation:h`, grouped, negative values',
    data: [
      { type: 'bar', orientation: 'h', y: [1, 2, 3], x: [12, -8, 15] },
      { type: 'bar', orientation: 'h', y: [1, 2, 3], x: [9, -3, 6] },
    ],
    layout: base({ barmode: 'group' }),
  },
  {
    name: 'bar per-bar colors + outline',
    note: '`marker.color` array, `marker.line.color/width`',
    data: [{ type: 'bar', x: [1, 2, 3, 4, 5], y: [3, 5, 2, 6, 4], marker: { color: ['#e41a1c', '#377eb8', '#4daf4a', '#984ea3', '#ff7f00'], line: { color: '#222', width: 2 } } }],
    layout: base(),
  },
  {
    name: 'bar width + offset',
    note: 'per-trace data-unit `width` (array) and `offset` (overlay)',
    data: [
      { type: 'bar', x: [1, 2, 3, 4], y: [4, 6, 5, 7], width: [0.8, 0.6, 0.4, 0.2] },
      { type: 'bar', x: [1, 2, 3, 4], y: [2, 3, 2, 3], width: 0.3, offset: 0.1 },
    ],
    layout: base({ barmode: 'overlay' }),
  },
  {
    name: 'bar nulls + zeros',
    note: 'null sizes skipped, zero-height bars blank, null position',
    data: [
      { type: 'bar', x: [1, 2, 3, 4, 5, 6], y: [5, null, 0, 7, 3, 4] },
      { type: 'bar', x: [1, 2, null, 4, 5, 6], y: [2, 3, 4, null, 1, 2] },
    ],
    layout: base({ barmode: 'stack' }),
  },
  {
    name: 'bar hourly array ticks (path)',
    note: 'HourlyPlot shape: 24 hourly bars, 12h labels via tickvals/ticktext, stacked',
    data: [
      { type: 'bar', x: range(24, h => h), y: range(24, h => Math.round(20 + 15 * Math.sin((h - 6) / 3.8))) },
      { type: 'bar', x: range(24, h => h), y: range(24, h => Math.round(12 + 10 * Math.cos((h - 17) / 3))) },
    ],
    layout: base({
      barmode: 'stack',
      xaxis: { tickvals: range(12, i => 2 * i), ticktext: range(12, i => `${(2 * i) % 12 || 12}${2 * i < 12 ? 'a' : 'p'}`) },
    }),
  },
  {
    name: 'bar grouped + line date (crashes)',
    note: 'grouped yearly bars on a date axis with an overlaid scatter line (cancels min-dtick)',
    data: [
      { type: 'bar', x: ['2019-01-01', '2020-01-01', '2021-01-01', '2022-01-01', '2023-01-01'], y: [40, 55, 38, 61, 47] },
      { type: 'bar', x: ['2019-01-01', '2020-01-01', '2021-01-01', '2022-01-01', '2023-01-01'], y: [22, 30, 25, 35, 28] },
      { type: 'scatter', mode: 'lines+markers', x: ['2019-01-01', '2020-01-01', '2021-01-01', '2022-01-01', '2023-01-01'], y: [31, 42.5, 31.5, 48, 37.5], line: { color: '#333' } },
    ],
    layout: base({ barmode: 'group', yaxis: { title: { text: 'Deaths' } } }),
  },
  {
    name: 'bar legendonly excluded from grouping',
    note: '`visible:legendonly` bar trace takes no group slot',
    data: [
      { type: 'bar', x: [1, 2, 3], y: [3, 4, 5] },
      { type: 'bar', x: [1, 2, 3], y: [9, 9, 9], visible: 'legendonly' },
      { type: 'bar', x: [1, 2, 3], y: [2, 5, 1] },
    ],
    layout: base({ barmode: 'group' }),
  },
  // --- dates as `Date`s and epoch ms (local wall-clock, as in plotly) -------
  {
    name: 'dates as Date objects (path Rides)',
    note: '`Date` x values, range, and tickvals: local midnight sits on the tick, whatever the timezone',
    data: [{ type: 'scatter', mode: 'lines+markers', x: range(6, i => new Date(2024, i, 1)), y: [3, 5, 2, 6, 4, 7] }],
    layout: base({ xaxis: { range: [new Date(2023, 11, 20), new Date(2024, 5, 10)], tickmode: 'array', tickvals: range(6, i => new Date(2024, i, 1)) } }),
  },
  {
    name: 'dates as epoch ms',
    note: "`type: 'date'` with numbers; DST starts inside the range",
    data: [
      { type: 'scatter', mode: 'markers', x: range(8, i => new Date(2024, 2, 6 + i).getTime()), y: [3, 5, 2, 6, 4, 7, 5, 3] },
      { type: 'bar', x: range(8, i => new Date(2024, 2, 6 + i).getTime()), y: [2, 3, 1, 4, 2, 5, 3, 1] },
    ],
    layout: base({ xaxis: { type: 'date', tick0: new Date(2024, 2, 6).getTime(), dtick: 86400000 } }),
  },
  // --- shapes --------------------------------------------------------------
  ...shapeConfigs(),
  // --- annotations ---------------------------------------------------------
  ...annotationConfigs(),
  // --- a second y axis, `title.standoff`, `domain` -------------------------
  ...dualAxisConfigs(),
  // --- `xaxis2` / `yaxis2` panels, `scaleanchor` ------------------------------
  ...subplotConfigs(),
  // --- step lines, marker opacity, patterns, `barnorm` ----------------------
  ...markStyleConfigs(),
  // --- bar labels, zorder --------------------------------------------------
  ...barTextConfigs(),
  // --- scatter fills -------------------------------------------------------
  ...fillConfigs(),
  // --- heatmaps, colorbars ---------------------------------------------------
  ...heatmapConfigs(),
  // --- stacked areas ---------------------------------------------------------
  ...stackConfigs(),
  // --- marker symbols ----------------------------------------------------------
  ...symbolConfigs(),
  // --- scatter labels, marker outlines ----------------------------------------
  ...scatterTextConfigs(),
  // --- tick prefixes / suffixes, text shadows --------------------------------
  ...affixShadowConfigs(),
  // --- `<span style>` runs ----------------------------------------------------
  ...spanConfigs(),

  // --- seriesTraces, legendBelow, uniformtext, rotated annotations -----------
  ...plotKitConfigs(),
  // --- legend --------------------------------------------------------------
  ...legendConfigs(),
  // --- category axes, tick angles, automargin, titles ----------------------
  ...categoryConfigs(),
  // --- household-vehicles --------------------------------------------------
  ...hhvsConfigs(),
]
