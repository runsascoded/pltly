// Figures rendered by both plotly and `<SvgPlot>` for the scene-parity harness
// (`e2e/svg-scene-parity.spec.ts`) and the side-by-side review page (`demo/svg.html`).
// Shapes are drawn from specs/plotly-usage-inventory.md §a (path / ctbk / crashes).
import type { Layout, Trace } from '../../src/svg/schema'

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

const x10 = range(10, i => i + 1)
const MONTH_MS = 30 * 86_400_000

const lines3 = (extra: Partial<Trace>[] = [{}, {}, {}], names = ['Alpha', 'Beta', 'Gamma']): Trace[] => extra.map((e, i) => ({
  type: 'scatter', mode: 'lines', name: names[i], x: x10, y: x10.map(v => v * (1 + i / 2) + i), ...e,
} as Trace))
/** pltly demo (`demo/src/main.tsx` `baseLayout`) shape: short plot, horizontal legend below. */
const DEMO_LAYOUT: Layout = { width: W, height: 220, margin: { l: 36, r: 16, t: 8, b: 28 }, legend: { orientation: 'h', y: -0.2 } }
const withLegend = (layout: Layout = {}): Layout => ({ width: W, height: H, margin: MARGIN, ...layout })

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
  // --- legend --------------------------------------------------------------
  ...legendConfigs(),
]
