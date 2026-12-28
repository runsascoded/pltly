// Fixtures for the hover-parity page (`svg-hover.tsx`) and spec (`e2e/svg-hover-parity.spec.ts`):
// `<Plot>` props rendered by both backends, then hovered at the same positions.
import type { PlotProps } from 'pltly/react'
import { x, lineData, shadowData, multiData, barData, baseLayout } from './fixtures'
import { HHVS_VIEWS, HHVS_WIDTH, hhvsProps } from './hhvs-fixtures'
import { atomCounts, crowding, glAtoms, glIds, glVoxels, hubHistory, jointHist, maxDims, nVoxels, samples, subplotConfigs, TOMAT_SCALE } from './svg-configs'

export interface HoverFixture {
  id: string
  title: string
  note: string
  props: Omit<PlotProps, 'backend' | 'onHover' | 'onUnhover'>
  /** Container width (default 600). */
  width?: number
}

const FRUITS = ['Apples', 'Bananas', 'Cherries', 'Dates', 'Elderberries', 'Figs', 'Grapes']
const fruitBars = FRUITS.map((_, i) => i)

const layout = (extra: Record<string, unknown> = {}) => ({
  height: 300,
  margin: { l: 50, r: 20, t: 20, b: 40 },
  showlegend: false,
  ...extra,
})

const months = ['2024-01-01', '2024-02-01', '2024-03-01', '2024-04-01', '2024-05-01', '2024-06-01', '2024-07-01', '2024-08-01']
const days = Array.from({ length: 12 }, (_, i) => `2024-03-${String(i + 1).padStart(2, '0')}`)
const big = [12500, 18200, 9400, 22100, 30400, 27800, 16600, 21000]
/** Bars on a log y: zeros (which plotly draws off the bottom and labels `0`), and sizes across decades. */
const logBarData = [
  { type: 'bar' as const, name: 'a', x: [1, 2, 3, 4, 5, 6], y: [3, 0, 120, 45, 2000, 8] },
  { type: 'bar' as const, name: 'b', x: [1, 2, 3, 4, 5, 6], y: [10, 5, 30, 0, 500, 90] },
]
/** apvd's error plot: loss and error over log-spaced steps, for log axes. */
const logSteps = [1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233, 377, 610, 987]
const logData = [
  { type: 'scatter', mode: 'lines+markers', name: 'loss', x: logSteps, y: logSteps.map(s => 4 * s ** -0.8 + 0.002) },
  { type: 'scatter', mode: 'lines+markers', name: 'error', x: logSteps, y: logSteps.map(s => 1.5 * s ** -0.6 + 0.004) },
]
const markers = (d: typeof lineData) => d.map(t => ({ ...t, mode: 'lines+markers' }))
/** Two of `lineData`'s traces as bubbles: sizes that alternate big and small, so neighbors overlap. */
const bubbleData = lineData.slice(0, 2).map((t, k) => ({
  ...t,
  mode: 'markers',
  marker: { size: k ? [30, 12, 48, 16, 24, 70, 10, 36, 20, 44] : [10, 70, 14, 90, 20, 60, 8, 50, 30, 76], color: t.line.color },
}))
const hbarData = [
  { type: 'bar', orientation: 'h', name: 'Harmonized', y: [1, 2, 3, 4, 5], x: [30, 12, 22, 8, 17], marker: { color: '#1f77b4' } },
  { type: 'bar', orientation: 'h', name: 'Raw', y: [1, 2, 3, 4, 5], x: [25, 15, 20, 11, 9], marker: { color: '#ff7f0e' } },
]
/** Values from 1 to millions on both axes, for `exponentformat: 'power'`. */
const powerX = [1, 30, 800, 2e4, 3e5, 4e6]
const powerData = [
  { type: 'scatter', mode: 'lines+markers', name: 'reads', x: powerX, y: [2e3, 9e4, 4.5e5, 1.2e6, 2.6e6, 3.1e6] },
  { type: 'scatter', mode: 'lines+markers', name: 'writes', x: powerX, y: [800, 3e4, 2.1e5, 7.5e5, 1.4e6, 2.2e6] },
]

const zorderData = [
  { type: 'bar', name: 'Top', x: [1, 2, 3, 4, 5], y: [5, 4, 3, 6, 5], width: 0.5, zorder: 2 },
  { type: 'bar', name: 'Mid', x: [1, 2, 3, 4, 5], y: [7, 6, 8, 7, 9], width: 0.5 },
  { type: 'scatter', mode: 'lines+markers', name: 'Line', x: [1, 2, 3, 4, 5], y: [5, 4, 3, 6, 5], zorder: -1 },
]

/** Bars on `y`, a line on a right `y2` a hundredth of their size. */
const ratioData = [
  { type: 'bar', name: 'Deaths', x: [1, 2, 3, 4, 5, 6], y: [590, 556, 589, 542, 604, 697] },
  { type: 'bar', name: 'Homicides', x: [1, 2, 3, 4, 5, 6], y: [376, 371, 388, 402, 372, 305] },
  { type: 'scatter', mode: 'lines+markers', name: 'Ratio', x: [1, 2, 3, 4, 5, 6], y: [1.57, 1.5, 1.52, 1.35, 1.62, 2.29], yaxis: 'y2', hovertemplate: '%{y:.2f}x<extra>Ratio</extra>' },
]
const twoAxisLines = [
  { type: 'scatter', mode: 'lines+markers', name: 'Left', x, y: x.map(v => 3 + (v % 4)) },
  { type: 'scatter', mode: 'lines+markers', name: 'Right', x, y: x.map(v => 1000 * (2 + (v % 3))), yaxis: 'y2' },
]
const y2Layout = (extra: Record<string, unknown> = {}, y2: Record<string, unknown> = {}) => layout({ margin: { l: 50, r: 60, t: 20, b: 40 }, yaxis2: { overlaying: 'y', side: 'right', ...y2 }, ...extra })
const spiked = (spikesnap: string) => ({ showspikes: true, spikemode: 'toaxis+across+marker', spikesnap, spikethickness: 2 })

/** A WebGL line (with repeated x: ties) and an SVG one. */
const glLineData: HoverFixture['props']['data'] = [
  { type: 'scattergl', name: 'gl', mode: 'lines+markers', x: [1, 2, 2, 3, 4, 5, 6, 7, 8], y: [3, 5, 4, 6, 2, null, 7, 5, 6] },
  { type: 'scatter', name: 'svg', mode: 'lines+markers', x: [1, 2, 3, 4, 5, 6, 7, 8], y: [6, 4, 3, 5, 6, 4, 3, 5] },
]

/** tomat's joint histogram, 12 bins a side: log counts colored, the counts in `customdata`. */
const jh = jointHist(12)
const jhMax = Math.max(...jh.counts.flat())
const tomatHeat = {
  type: 'heatmap' as const,
  x: jh.centers,
  y: jh.centers,
  z: jh.counts.map(row => row.map(v => v > 0 ? Math.log10(v + 1) : 0)),
  customdata: jh.counts,
  colorscale: TOMAT_SCALE,
  zauto: false,
  zmin: 0,
  zmax: Math.log10(jhMax + 1),
  colorbar: { thickness: 12, title: { text: 'count' } },
}
const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']
const hours = ['6am', '9am', 'noon', '3pm', '6pm']
/** Categories both ways, a missing cell or two, `text` per cell. */
const busyHeat = {
  type: 'heatmap' as const,
  x: hours,
  y: weekdays,
  z: weekdays.map((_, r) => hours.map((_, c) => (r + c) % 6 === 4 ? null : ((r * 7 + c * 3) % 11) - 3)),
  text: weekdays.map(d => hours.map(h => `${d} ${h}`)),
  xgap: 2,
  ygap: 2,
  colorscale: 'Viridis' as const,
}

/** A case from `subplotConfigs` (`svg-configs.ts`), by part of its name. */
function subplot(name: string) {
  const cfg = subplotConfigs().find(c => c.name.includes(name))
  if (!cfg) throw new Error(`no subplot config ${name}`)
  return cfg
}

export const HOVER_FIXTURES: HoverFixture[] = [
  { id: 'heatmap-closest-template', title: "joint histogram heatmap, 'closest', a template (tomat)", note: "cells hover anywhere over them; `%{customdata:,.0f}` (2D, by cell) and `%{x:.3g}`; no hover past the cells", props: { data: [{ ...tomatHeat, hovertemplate: 'true=%{x:.3g}<br>pred=%{y:.3g}<br>count=%{customdata:,.0f}<extra></extra>' }], layout: layout({ hovermode: 'closest', margin: { l: 50, r: 80, t: 20, b: 40 } }) } },
  { id: 'heatmap-closest', title: "heatmap, 'closest', default labels", note: "`x: …<br>y: …<br>z: …` (no common label), z formatted over the color range; the label's color plotly's line color", props: { data: [tomatHeat], layout: layout({ hovermode: 'closest', margin: { l: 50, r: 80, t: 20, b: 40 } }) } },
  { id: 'heatmap-categories-gaps', title: "heatmap on categories, gaps, missing cells, 'closest'", note: '`text` per cell (`z: ` prefixed); a missing cell still hovers (`hoverongaps`), its z blank', props: { data: [busyHeat], layout: layout({ hovermode: 'closest' }) } },
  { id: 'heatmap-no-hover-gaps', title: "heatmap, `hoverongaps: false`, 'closest'", note: 'missing cells hover nothing', props: { data: [{ ...busyHeat, hoverongaps: false, zhoverformat: '+.1f' }], layout: layout({ hovermode: 'closest' }) } },
  { id: 'heatmap-x-line', title: "heatmap under a line, 'x'", note: "the line's point and the cell under the pointer; `hoverinfo: 'z+text'`", props: { data: [{ type: 'heatmap', z: [[1, 2, 3, 4], [3, 1, 4, 2], [2, 4, 1, 3]], x0: 1, dx: 2, text: [['a', 'b', 'c', 'd'], ['e', 'f', 'g', 'h'], ['i', 'j', 'k', 'l']], hoverinfo: 'z+text', showscale: false }, { type: 'scatter', mode: 'lines+markers', x: [1, 3, 5, 7], y: [0, 2, 1, 2] }], layout: layout({ hovermode: 'x' }) } },
  { id: 'heatmap-log', title: "heatmap on log axes, 'closest'", note: 'bins between log-spaced centers; the hovered x / y are the centers', props: { data: [{ type: 'heatmap', x: [1, 2, 5, 10, 20, 50], y: [1, 3, 10, 30], z: [[1, 2, 3, 4, 5, 6], [2, 3, 4, 5, 6, 7], [3, 4, 5, 6, 7, 8], [4, 5, 6, 7, 8, 9]], showscale: false }], layout: layout({ hovermode: 'closest', xaxis: { type: 'log' }, yaxis: { type: 'log' } }) } },

  { id: 'x-unified-lines', title: "'x unified', lines", note: 'unified box: x header, one row per trace', props: { data: lineData, layout: layout({ hovermode: 'x unified' }) } },
  { id: 'x-unified-markers', title: "'x unified', lines+markers", note: 'marker symbols in rows', props: { data: markers(lineData), layout: layout({ hovermode: 'x unified' }) } },
  { id: 'x-lines', title: "'x', lines", note: 'per-trace labels + common x label; overlap avoidance', props: { data: lineData, layout: layout({ hovermode: 'x' }) } },
  { id: 'x-close-traces', title: "'x', close traces", note: 'labels pushed apart (hoverAvoidOverlaps)', props: { data: [0, 1, 2, 3, 4].map(k => ({ type: 'scatter', mode: 'lines', name: `T${k}`, x, y: x.map(v => v + k * 0.15) })), layout: layout({ hovermode: 'x' }) } },
  { id: 'closest-lines', title: "'closest', lines", note: 'default hovermode', props: { data: lineData, layout: layout() } },
  { id: 'closest-markers', title: "'closest', markers", note: 'marker radius in the distance', props: { data: lineData.map(t => ({ ...t, mode: 'markers', marker: { size: 10 } })), layout: layout({ hovermode: 'closest' }) } },
  {
    id: 'closest-bubbles',
    title: "'closest', bubbles",
    note: "each point's own radius in the distance (a midpoint is inside the bigger neighbor), and the label at its edge",
    props: { data: bubbleData, layout: layout({ hovermode: 'closest' }) },
  },
  { id: 'x-unified-bubbles', title: "'x unified', bubbles", note: "row symbols at the sizes' mean, bounded to 16", props: { data: bubbleData, layout: layout({ hovermode: 'x unified' }) } },
  { id: 'log-x-mode', title: "log axes, 'x'", note: "apvd's error plot: log x and y; values formatted from log10 (plotly `formatLog`, extra precision), events' x / y the data", props: { data: logData, layout: layout({ hovermode: 'x', xaxis: { type: 'log' }, yaxis: { type: 'log', dtick: 1 } }) } },
  { id: 'log-x-unified', title: "log y, 'x unified'", note: 'a log y in the unified box: rows formatted from log10; a `%{y:.3f}` template on the data', props: { data: logData.map((t, k) => k ? { ...t, hovertemplate: '%{y:.3f}' } : t), layout: layout({ hovermode: 'x unified', yaxis: { type: 'log' } }) } },
  { id: 'power-x-mode', title: "exponentformat 'power', 'x'", note: 'a log x and a linear y: hover values past 10³ as `×10<sup>p</sup>` (the labels, and the common x label, measured with their superscripts)', props: { data: powerData, layout: layout({ hovermode: 'x', xaxis: { type: 'log', exponentformat: 'power' }, yaxis: { exponentformat: 'power' } }) } },
  { id: 'power-x-unified', title: "exponentformat 'power', 'x unified'", note: "the unified box's title and rows, with superscripts", props: { data: powerData, layout: layout({ hovermode: 'x unified', xaxis: { type: 'log', exponentformat: 'power' }, yaxis: { exponentformat: 'power' } }) } },
  { id: 'log-bars-x', title: "stacked bars on a log y, 'x'", note: "sizes in data units, as plotly's: a zero bar's value `0`, a zero-based bar's label at its top", props: { data: logBarData, layout: layout({ hovermode: 'x', barmode: 'stack', yaxis: { type: 'log' } }) } },
  { id: 'log-bars-closest', title: "grouped bars on a log y, 'closest'", note: 'the pointer compared with bars in data units', props: { data: logBarData, layout: layout({ hovermode: 'closest', yaxis: { type: 'log' } }) } },
  { id: 'histogram-x', title: "histogram, 'x'", note: "each bin's span as its x (`a - b`, rounded to the data's precision); events' `binNumber` and `pointNumbers`, no `pointNumber`", props: { data: [{ type: 'histogram', x: samples(300, 7, 50, 12) }], layout: layout({ hovermode: 'x' }) } },
  { id: 'histogram-closest-log', title: "whole-number histogram on a log y, 'closest' (tomat)", note: "unit bins of one value each: the value, not a span; tomat's template", props: { data: [{ type: 'histogram', x: atomCounts, xbins: { start: 0, end: Math.max(...atomCounts) + 2, size: 1 }, hovertemplate: 'n_atoms = %{x}<br>count = %{y}<extra></extra>' }], layout: layout({ hovermode: 'closest', yaxis: { type: 'log' } }) } },
  { id: 'histogram-template-spans', title: "whole numbers in size-8 bins, a template's `%{x}` (tomat)", note: "bins' data differ: `%{x}` is the span (`0 - 7`)", props: { data: [{ type: 'histogram', x: maxDims, xbins: { start: 0, end: Math.max(...maxDims) + 8, size: 8 }, hovertemplate: 'max(nx,ny,nz) = %{x}<br>count = %{y}<extra></extra>' }], layout: layout({ hovermode: 'closest' }) } },
  { id: 'histogram-template-format', title: "millions in 250k bins on a log y, `%{x:,}` (tomat)", note: 'a format on `%{x}` formats the bin center, not the span', props: { data: [{ type: 'histogram', x: nVoxels, xbins: { start: 0, end: 25e6, size: 250e3 }, hovertemplate: 'n_voxels = %{x:,}<br>count = %{y}<extra></extra>' }], layout: layout({ hovermode: 'closest', yaxis: { type: 'log' } }) } },
  { id: 'scattergl-closest-log', title: "scattergl, 5,000 markers on a log y, 'closest' (tomat)", note: "WebGL hover: the nearest point's center (no marker edge), labels 1px from it", props: { data: [{ type: 'scattergl', mode: 'markers', x: glAtoms, y: glVoxels, marker: { color: '#7d3c98', size: 3, opacity: 0.35 }, text: glIds, hovertemplate: '%{text}<br>n_atoms = %{x}<br>n_voxels = %{y:,}<extra></extra>' }], layout: layout({ hovermode: 'closest', yaxis: { type: 'log' } }) } },
  { id: 'scattergl-x', title: "scattergl and scatter lines, 'x'", note: 'a WebGL trace beside an SVG one: its distance is along x, ties to its first point', props: { data: glLineData, layout: layout({ hovermode: 'x' }) } },
  { id: 'scattergl-x-unified', title: "scattergl and scatter lines, 'x unified'", note: '', props: { data: glLineData, layout: layout({ hovermode: 'x unified' }) } },
  // (one point in 500 inside the y range, ~2.6px apart: plotly's tree returns tied points in its own order)
  { id: 'scattergl-tree-x', title: "scattergl, 100,000 points, 'x', a y range", note: "from 1e5 points plotly's WebGL hover searches a tree: in 'x' mode, only points in the y range shown", props: { data: [{ type: 'scattergl', mode: 'markers', x: Array.from({ length: 100_000 }, (_, i) => i), y: Array.from({ length: 100_000 }, (_, i) => i % 500 === 250 ? 100 + (i % 1500) / 10 : 900) }], layout: layout({ hovermode: 'x', yaxis: { range: [0, 400] } }) } },
  // (bins over the data's bulk: stock 2.35.3 emits no hover event between two empty bins of a trace, the fork does)
  { id: 'histogram-x-unified-stack', title: "stacked histograms, 'x unified'", note: "shared bins (the first trace's `xbins`): one span in the title", props: { data: [{ type: 'histogram', x: samples(200, 11, 40, 8), name: 'a', xbins: { start: 20, end: 70, size: 5 } }, { type: 'histogram', x: samples(200, 23, 50, 10), name: 'b' }], layout: layout({ hovermode: 'x unified', barmode: 'stack' }) } },
  { id: 'x-unified-bars-group', title: "'x unified', grouped bars", note: 'bars win: box beside the group', props: { data: barData, layout: layout({ hovermode: 'x unified' }) } },
  { id: 'x-unified-bars-stack', title: "'x unified', stacked bars", note: 'default traceorder reversed', props: { data: barData, layout: layout({ hovermode: 'x unified', barmode: 'stack' }) } },
  { id: 'x-unified-bars-stack-groups', title: "'x unified', stacked bars, a legendgroup each", note: "top-first, as without groups (pltly's `stackTraceorder`; plotly's `grouped+reversed` lists one-trace groups bottom-first)", props: { data: barData.map(t => ({ ...t, legendgroup: t.name })), layout: layout({ hovermode: 'x unified', barmode: 'stack', showlegend: true }) } },
  { id: 'x-bars-group', title: "'x', grouped bars", note: 'labels at the group extent', props: { data: barData, layout: layout({ hovermode: 'x' }) } },
  { id: 'closest-bars', title: "'closest', grouped bars", note: 'one bar', props: { data: barData, layout: layout({ hovermode: 'closest' }) } },
  { id: 'y-unified-hbars', title: "'y unified', horizontal bars", note: 'HarmonizationPage shape', props: { data: hbarData, layout: layout({ hovermode: 'y unified' }) } },
  { id: 'y-unified-hbars-stack', title: "'y unified', stacked horizontal bars", note: '', props: { data: hbarData, layout: layout({ hovermode: 'y unified', barmode: 'stack' }) } },
  {
    id: 'x-unified-relative-line',
    title: "'x unified', relative bars + line",
    note: 'path RidesPlot shape: bars last in the box',
    props: {
      data: [
        { type: 'bar', name: 'Up', x, y: x.map(v => (v % 3) + 2) },
        { type: 'bar', name: 'Down', x, y: x.map(v => -((v % 4) + 1)) },
        { type: 'scatter', mode: 'lines', name: 'Net', x, y: x.map(v => (v % 3) + 2 - ((v % 4) + 1)), line: { color: '#333' } },
      ],
      layout: layout({ hovermode: 'x unified', barmode: 'relative' }),
    },
  },
  { id: 'date-x-unified', title: "'x unified', daily date axis", note: 'header is the date hover text', props: { data: lineData.map(t => ({ ...t, x: days, y: [...t.y, 6, 7] })), layout: layout({ hovermode: 'x unified', xaxis: { type: 'date' } }) } },
  {
    id: 'date-monthly-bars',
    title: "'x unified', monthly stacked bars, hoverformat",
    note: 'ctbk shape: `xaxis.hoverformat: %b %Y`, ms `width`',
    props: {
      data: [
        { type: 'bar', name: 'Member', x: months, y: big, width: 20 * 86400000 },
        { type: 'bar', name: 'Casual', x: months, y: big.map(v => v / 3), width: 20 * 86400000 },
      ],
      layout: layout({ hovermode: 'x unified', barmode: 'stack', xaxis: { type: 'date', hoverformat: '%b %Y' } }),
    },
  },
  {
    id: 'template-y-fmt',
    title: 'hovertemplate `%{y:,.0f}`',
    note: '`<extra></extra>` hides the name',
    props: { data: [{ type: 'scatter', mode: 'lines+markers', name: 'Rides', x: months, y: big, hovertemplate: '%{y:,.0f} rides<extra></extra>' }], layout: layout({ hovermode: 'x unified', xaxis: { type: 'date' } }) },
  },
  {
    id: 'fill-unified',
    title: 'fills, x unified',
    note: "swatches: under a line (raised 2px), alone (3px), under a line with markers; a trace with no line shows its fill's color",
    props: {
      data: [
        { type: 'scatter', mode: 'lines', name: 'Area', x: months, y: big.map(v => v / 2), fill: 'tozeroy' },
        { type: 'scatter', mode: 'none', name: 'Band', x: months, y: big.map(v => v * 0.8), fill: 'tonexty', fillcolor: 'rgba(200, 0, 100, 0.3)' },
        { type: 'scatter', mode: 'lines+markers', name: 'Top', x: months, y: big, fill: 'tonexty' },
      ],
      layout: layout({ hovermode: 'x unified', xaxis: { type: 'date' } }),
    },
  },
  {
    id: 'stack-unified',
    title: 'stacked areas, x unified (hbt HistoryChart)',
    note: "each row shows the trace's own value (not the stack's top), in reversed (stack) order; the `line-ns` ticks skip hover",
    props: hubHistory(''),
  },
  {
    id: 'stack-percent-unified',
    title: 'stacked areas, `groupnorm: percent`, x unified (hbt)',
    note: "each trace's share of the year's total",
    props: hubHistory('percent'),
  },
  {
    id: 'stack-gaps-unified',
    title: "stacked with gaps ('infer zero'), x unified",
    note: "B lacks x = 1, 4, 7 and A lacks x = 6 (and a y at x = 3): the stack's added points, hovered",
    props: {
      data: [
        { type: 'scatter', mode: 'lines+markers', name: 'A', x: [1, 2, 3, 4, 5, 7], y: [3, 4, null, 2, 5, 4], stackgroup: 's' },
        { type: 'scatter', mode: 'lines+markers', name: 'B', x: [2, 3, 5, 6], y: [2, 3, 2, 1], stackgroup: 's' },
        { type: 'scatter', mode: 'lines+markers', name: 'C', x: [1, 2, 3, 4, 5, 6, 7], y: [1, 1, 2, 2, 3, 3, 2], stackgroup: 's' },
      ],
      layout: layout({ hovermode: 'x unified' }),
    },
  },
  {
    id: 'fill-closest',
    title: 'fills, closest',
    note: "an awair-style band (`hoverinfo: 'skip'`) around a line; a `toself` square hovered on its points; labels in the fill's color without a line",
    props: {
      data: [
        { type: 'scatter', mode: 'lines', x: months, y: big.map(v => v * 0.9), line: { color: 'transparent' }, showlegend: false, hoverinfo: 'skip' },
        { type: 'scatter', mode: 'lines', x: months, y: big.map(v => v * 1.1), fill: 'tonexty', fillcolor: '#1f77b433', line: { color: 'transparent' }, showlegend: false, hoverinfo: 'skip' },
        { type: 'scatter', mode: 'lines', name: 'Rides', x: months, y: big, line: { color: '#1f77b4' } },
        { type: 'scatter', mode: 'none', name: 'Floor', x: months, y: big.map(v => v / 3), fill: 'tozeroy' },
        { type: 'scatter', mode: 'lines', name: 'Box', x: [months[1], months[3], months[3], months[1], months[1]], y: [26000, 26000, 32000, 32000, 26000], fill: 'toself', hoveron: 'points' },
      ],
      layout: layout({ xaxis: { type: 'date' } }),
    },
  },
  {
    id: 'text-unified',
    title: 'scatter labels, x unified',
    note: 'rows for a labels-only trace (its "Aa"), labelled lines, and outlined markers',
    props: {
      data: [
        { type: 'scatter', mode: 'text', name: 'Labels', x: months, y: big.map(v => v * 1.1), text: big.map(v => `${Math.round(v / 1000)}k`), textposition: 'top center', textfont: { color: '#9467bd' } },
        { type: 'scatter', mode: 'lines+text', name: 'Lines', x: months, y: big, text: big.map((v, i) => i % 3 ? '' : `${v}`), textposition: 'bottom center' },
        { type: 'scatter', mode: 'lines+markers', name: 'Outlined', x: months, y: big.map(v => v / 2), marker: { size: 9, color: '#fff', line: { width: 2, color: '#2ca02c' } }, line: { color: '#2ca02c' } },
      ],
      layout: layout({ hovermode: 'x unified', xaxis: { type: 'date' } }),
    },
  },
  {
    id: 'text-closest',
    title: 'scatter labels, closest',
    note: "a labels-only trace hovers like points; transparent markers' labels take the outline's color",
    props: {
      data: [
        { type: 'scatter', mode: 'text', name: 'Labels', x: months, y: big, text: big.map(v => `${Math.round(v / 1000)}k`) },
        { type: 'scatter', mode: 'markers', name: 'Rings', x: months, y: big.map(v => v / 2), marker: { size: 12, color: 'rgba(0, 0, 0, 0)', line: { width: 2, color: '#d62728' } } },
      ],
      layout: layout({ xaxis: { type: 'date' } }),
    },
  },
  {
    id: 'affix-x-unified',
    title: 'tick prefix / suffix, x unified',
    note: "hover labels get `tickprefix` / `ticksuffix` wherever ticks would, and also where `show*` hides them on ticks (unless `'none'`)",
    props: {
      data: [
        { type: 'scatter', mode: 'lines+markers', name: 'A', x: months, y: big },
        { type: 'scatter', mode: 'lines+markers', name: 'B', x: months, y: big.map(v => v / 2) },
      ],
      layout: layout({ hovermode: 'x unified', xaxis: { type: 'date', ticksuffix: ' ET', showticksuffix: 'last' }, yaxis: { tickprefix: '$', showtickprefix: 'first', ticksuffix: 'k' } }),
    },
  },
  {
    id: 'affix-closest',
    title: 'tick prefix / suffix, closest',
    note: "per-point labels and the x axis label, `ticksuffix: '%'` with `showticksuffix: 'none'` on x",
    props: {
      data: [{ type: 'bar', name: 'A', x: ['a', 'b', 'c', 'd'], y: [12, 40, 25, 33] }],
      layout: layout({ xaxis: { ticksuffix: '%', showticksuffix: 'none' }, yaxis: { ticksuffix: '%' } }),
    },
  },
  {
    id: 'template-customdata',
    title: 'hovertemplate customdata / fullData.name',
    note: "'x' mode: `%{customdata[0]}`, `%{customdata[1]:.1%}`, `%{fullData.name}`, `<br>`",
    props: {
      data: [
        { type: 'scatter', mode: 'lines+markers', name: 'Entries', x, y: x.map(v => v * 3), customdata: x.map(v => [`st${v}`, v / 20]), hovertemplate: '%{fullData.name}: %{y}<br>%{customdata[0]} (%{customdata[1]:.1%})<extra></extra>' },
        { type: 'scatter', mode: 'lines+markers', name: 'Exits', x, y: x.map(v => v * 2 + 4), customdata: x.map(v => [`st${v}`, v / 40]), hovertemplate: '%{customdata[0]}: %{y:.1f}<extra>%{fullData.name}</extra>' },
      ],
      layout: layout({ hovermode: 'x' }),
    },
  },
  {
    id: 'template-date',
    title: 'hovertemplate date format',
    note: '`%{x|%b %d, %Y}` in a unified box',
    props: { data: lineData.slice(0, 2).map(t => ({ ...t, x: days.slice(0, 10), hovertemplate: '%{x|%b %d, %Y}: %{y:.2f}' })), layout: layout({ hovermode: 'x unified', xaxis: { type: 'date' } }) },
  },
  {
    id: 'hoverformat-axes',
    title: 'axis hoverformat',
    note: "'x' mode: `yaxis.hoverformat: .3f`, `xaxis.hoverformat: .1f`",
    props: { data: lineData, layout: layout({ hovermode: 'x', xaxis: { hoverformat: '.1f' }, yaxis: { hoverformat: '.3f' } }) },
  },
  {
    id: 'tickformat-pct',
    title: 'tickformat without hoverformat',
    note: "hover uses `.0%`; trace `yhoverformat` overrides it on B",
    props: {
      data: [
        { type: 'scatter', mode: 'lines', name: 'A', x, y: x.map(v => v / 13) },
        { type: 'scatter', mode: 'lines', name: 'B', x, y: x.map(v => v / 17), yhoverformat: '.2%' },
      ],
      layout: layout({ hovermode: 'x unified', yaxis: { tickformat: '.0%' } }),
    },
  },
  {
    id: 'skip-shadows',
    title: "hoverinfo: 'skip' shadows",
    note: 'shadow traces never hover (unified)',
    props: { data: shadowData.map(t => t.showlegend === false ? { ...t, hoverinfo: 'skip' } : t), layout: layout({ hovermode: 'x unified' }) },
  },
  {
    id: 'hoverinfo-flags',
    title: 'hoverinfo flags',
    note: "'x' mode: `y+name`, `x+y` (no name), `none` (no label, still hovered)",
    props: {
      data: [
        { ...lineData[0], hoverinfo: 'y+name' },
        { ...lineData[1], hoverinfo: 'x+y' },
        { ...lineData[2], hoverinfo: 'none' },
      ],
      layout: layout({ hovermode: 'x' }),
    },
  },
  {
    id: 'hover-text',
    title: 'text / hovertext',
    note: "'closest': per-point `text`, and `hovertext` overriding it",
    props: {
      data: [
        { ...lineData[0], mode: 'lines+markers', text: x.map(v => `pt ${v}`) },
        { ...lineData[1], mode: 'lines+markers', text: x.map(v => `t${v}`), hovertext: x.map(v => `ht ${v}`) },
      ],
      layout: layout({ hovermode: 'closest' }),
    },
  },
  {
    id: 'hoverlabel-styled',
    title: 'hoverlabel styling',
    note: "'x' mode: layout bgcolor/bordercolor/font, trace `align: 'right'`, `namelength: 4`",
    props: {
      data: [
        { ...lineData[0], name: 'Alpha channel', hoverlabel: { align: 'right' } },
        { ...lineData[1], name: 'Bravo station', hoverlabel: { namelength: 4, font: { size: 15 } } },
      ],
      layout: layout({ hovermode: 'x', hoverlabel: { bgcolor: '#ffffe0', bordercolor: '#888', font: { family: 'Georgia, serif', size: 12, color: '#222' } } }),
    },
  },
  {
    id: 'hoverlabel-unified-styled',
    title: 'unified hoverlabel styling',
    note: 'bgcolor + font; long names truncated at 15',
    props: {
      data: [
        { ...lineData[0], name: 'A very long trace name indeed' },
        { ...lineData[1], name: 'Short' },
      ],
      layout: layout({ hovermode: 'x unified', hoverlabel: { bgcolor: '#eef', font: { size: 11, color: '#333' } } }),
    },
  },
  {
    id: 'spikes-toaxis-across',
    title: "spikes `toaxis+across`",
    note: "crashes YtdDeaths: 'x' hover, both axes' spikes",
    props: {
      data: lineData,
      layout: layout({ hovermode: 'x', xaxis: { showspikes: true, spikemode: 'toaxis+across' }, yaxis: { showspikes: true, spikemode: 'toaxis+across' } }),
    },
  },
  {
    id: 'spikes-styled',
    title: 'spikes: marker, cursor snap, color/dash/thickness',
    note: "'closest': x `marker+toaxis`, `spikesnap: cursor`; y `spikecolor`, `longdash`, thickness 2",
    props: {
      data: markers(lineData),
      layout: layout({ hovermode: 'closest', xaxis: { spikemode: 'marker+toaxis', spikesnap: 'cursor' }, yaxis: { showspikes: true, spikecolor: '#d62728', spikedash: 'longdash', spikethickness: 2 } }),
    },
  },
  {
    id: 'spikes-snap-data',
    title: "spikes `spikesnap: 'data'`, small hoverdistance",
    note: "'closest', `hoverdistance: 5`: spikes to the nearest point even where no label shows",
    props: {
      data: markers(lineData),
      layout: layout({ hovermode: 'closest', hoverdistance: 5, xaxis: { spikesnap: 'data' }, yaxis: { spikesnap: 'data', spikemode: 'across' } }),
    },
  },
  {
    id: 'spikes-bars',
    title: 'spikes on grouped bars',
    note: "'x' mode: the x spike sits at the group position, not the bar center",
    props: { data: barData, layout: layout({ hovermode: 'x', xaxis: { showspikes: true }, yaxis: { showspikes: true } }) },
  },
  {
    id: 'edges',
    title: 'labels at the plot edges',
    note: "'x' mode, long names: labels flip to the left near the right edge",
    props: { data: lineData.map((t, k) => ({ ...t, name: ['Northbound total', 'Southbound total', 'Both directions'][k] })), layout: layout({ hovermode: 'x', margin: { l: 30, r: 5, t: 5, b: 30 } }) },
  },
  { id: 'legend-grouped', title: 'unified, legendgroups', note: 'rows grouped by legendgroup (7px gaps)', props: { data: multiData, layout: layout({ hovermode: 'x unified' }) } },
  {
    id: 'legend-fade',
    title: 'pinned trace (fade)',
    note: "`soloTrace: 'A'`: faded traces still hover; their row symbols fade",
    props: { data: lineData, layout: layout({ hovermode: 'x unified' }), soloTrace: 'A' },
  },
  {
    id: 'legend-hide',
    title: "pinned trace (soloMode: 'hide')",
    note: "`soloTrace: 'B'`: hidden traces don't hover",
    props: { data: lineData, layout: layout({ hovermode: 'x unified' }), soloTrace: 'B', soloMode: 'hide' },
  },
  {
    id: 'legend-fade-x',
    title: "pinned trace (fade, 'x' mode, activeStyle)",
    note: "`soloTrace: 'C'`, active line width 5",
    props: { data: lineData, layout: layout({ hovermode: 'x' }), soloTrace: 'C', activeStyle: () => ({ line: { width: 5 } }) },
  },
  {
    id: 'gaps',
    title: 'gaps',
    note: "'x unified' over `null` values",
    props: { data: [{ type: 'scatter', mode: 'lines+markers', name: 'G', x, y: [1, 3, null, 4, 6, null, null, 5, 7, 8] }, lineData[2]], layout: layout({ hovermode: 'x unified' }) },
  },
  { id: 'hovermode-false', title: 'hovermode: false', note: 'nothing hovers', props: { data: lineData, layout: layout({ hovermode: false }) } },
  { id: 'dismiss', title: 'dismissal (default-fade)', note: "`scroll-hover-dismiss`'s plot: tap shows, drag / tap-off clears", props: { data: lineData, layout: baseLayout } },
  // --- category axes (slice 4) ---
  {
    id: 'category-x-unified-stack',
    title: "category x, 'x unified', stacked bars",
    note: 'unified header = the category name',
    props: {
      data: [0, 1, 2].map(k => ({ type: 'bar', name: `S${k}`, x: FRUITS, y: fruitBars.map(i => ((i * 5 + k * 3) % 7) + 1) })),
      layout: layout({ hovermode: 'x unified', barmode: 'stack' }),
    },
  },
  {
    id: 'category-closest-template',
    title: "category x, 'closest', `%{x}` in hovertemplate",
    note: '`%{y:.2f} per<extra>%{x}</extra>`: the name box shows the category',
    props: {
      data: [0, 1].map(k => ({ type: 'bar', name: `G${k}`, x: FRUITS, y: fruitBars.map(i => ((i * 3 + k * 5) % 6) / 3 + 0.4), hovertemplate: '%{y:.2f} per<extra>%{x}</extra>' })),
      layout: layout({ hovermode: 'closest' }),
    },
  },
  {
    id: 'category-x-lines-spikes',
    title: "category x, 'x' mode lines + spikes",
    note: 'common x label = category; x spike at the category',
    props: {
      data: lineData.map(t => ({ ...t, x: FRUITS, y: t.y.slice(0, FRUITS.length) })),
      layout: layout({ hovermode: 'x', xaxis: { showspikes: true, spikemode: 'toaxis+across' } }),
    },
  },
  {
    id: 'category-hbars-y-unified',
    title: "category y, 'y unified', horizontal bars",
    note: 'header = the y category',
    props: {
      data: [0, 1].map(k => ({ type: 'bar', orientation: 'h', name: `H${k}`, y: FRUITS, x: fruitBars.map(i => ((i * 4 + k * 3) % 9) + 1) })),
      layout: layout({ hovermode: 'y unified', margin: { l: 90, r: 20, t: 20, b: 40 } }),
    },
  },
  {
    id: 'category-rotated-automargin',
    title: "category x, −45° labels + automargin, 'x unified'",
    note: 'hover over an automargin-resolved plot area',
    props: {
      data: [0, 1].map(k => ({ type: 'bar', name: `R${k}`, x: ['Union City', 'West New York', 'Mountain Lakes', 'West Windsor Township', 'Hoboken', 'Upper Saddle River'], y: [3, 5, 2, 6, 4, 7].map(v => v + k) })),
      layout: layout({ hovermode: 'x unified', barmode: 'stack', xaxis: { tickangle: -45, automargin: true } }),
    },
  },
  {
    id: 'bar-text-x-unified',
    title: "bar labels + bold, 'x unified'",
    note: "bar `text` also shows in hover labels; `<b>%{y}</b>` in a hovertemplate (crashes' per-year Total)",
    props: {
      data: [
        ...[0, 1].map(k => ({ type: 'bar' as const, name: `B${k}`, x: [1, 2, 3, 4, 5], y: [3, 5, 2, 6, 4].map(v => v + k), text: [0, 1, 2, 3, 4].map(i => `${'abcde'[i]}<br><b>${k}</b>`) })),
        { type: 'scatter', mode: 'markers', name: 'Total', showlegend: false, x: [1, 2, 3, 4, 5], y: [7, 11, 5, 13, 9], marker: { size: 0 }, hovertemplate: '<b>%{y:.1f}</b><extra>Total</extra>' },
      ],
      layout: layout({ hovermode: 'x unified', barmode: 'stack' }),
    },
  },
  {
    id: 'bar-text-closest',
    title: "bar labels + bold, 'closest'",
    note: 'mixed bold / regular runs in a per-point label',
    props: {
      data: [{ type: 'bar', name: 'B', x: [1, 2, 3, 4, 5], y: [3, 5, 2, 6, 4], text: [0, 1, 2, 3, 4].map(i => `note ${i}`), hovertemplate: '<b>%{y}</b> crashes<br>%{text}, <b>wide bold run</b><extra></extra>' }],
      layout: layout({ hovermode: 'closest' }),
    },
  },
  {
    id: 'zorder-closest',
    title: "`zorder`, 'closest'",
    note: 'overlapping bars and lines: the topmost one wins ties',
    props: { data: zorderData, layout: layout({ hovermode: 'closest', barmode: 'overlay' }) },
  },
  {
    id: 'zorder-x',
    title: "`zorder`, 'x'",
    note: 'event points in `zorder` order; labels by position',
    props: { data: zorderData, layout: layout({ hovermode: 'x', barmode: 'overlay' }) },
  },
  {
    id: 'zorder-x-unified',
    title: "`zorder`, 'x unified'",
    note: 'bars and a line under them in one box',
    props: { data: zorderData, layout: layout({ hovermode: 'x unified', barmode: 'overlay' }) },
  },
  // --- a second y axis ---
  { id: 'y2-x-unified', title: "`yaxis2`, 'x unified'", note: 'crashes Homicides shape: grouped bars, a ratio line on `y2`', props: { data: ratioData, layout: y2Layout({ hovermode: 'x unified' }) } },
  { id: 'y2-x', title: "`yaxis2`, 'x'", note: 'labels of both axes kept apart', props: { data: ratioData, layout: y2Layout({ hovermode: 'x' }, { tickformat: '.1f' }) } },
  { id: 'y2-closest', title: "`yaxis2`, 'closest', spikes to the data", note: "each point's spike goes to its own axis, left or right", props: { data: twoAxisLines, layout: y2Layout({ hovermode: 'closest', xaxis: spiked('hovered data'), yaxis: spiked('hovered data') }, { ...spiked('hovered data'), spikecolor: '#a33' }) } },
  { id: 'y2-x-spikes', title: "`yaxis2`, 'x', spikes", note: "`spikesnap` 'data' left, 'cursor' right", props: { data: twoAxisLines, layout: y2Layout({ hovermode: 'x', xaxis: spiked('data'), yaxis: spiked('data') }, spiked('cursor')) } },
  { id: 'y2-spikes-right-only', title: '`yaxis2` spikes only', note: 'nothing to the left axis', props: { data: twoAxisLines, layout: y2Layout({ hovermode: 'closest' }, spiked('data')) } },
  { id: 'y2-bars', title: "`yaxis2`, bars on both axes, 'closest'", note: 'each axis has its own groups', props: { data: [{ type: 'bar', name: 'A', x: [1, 2, 3, 4], y: [5, 3, 6, 4] }, { type: 'bar', name: 'B', x: [1, 2, 3, 4], y: [2, 4, 3, 5] }, { type: 'bar', name: 'C', x: [1, 2, 3, 4], y: [10, 40, 20, 50], yaxis: 'y2', width: 0.3 }], layout: y2Layout({ hovermode: 'closest' }) } },
  { id: 'y2-bars-x', title: "`yaxis2`, bars on both axes, 'x'", note: '', props: { data: [{ type: 'bar', name: 'A', x: [1, 2, 3, 4], y: [5, 3, 6, 4] }, { type: 'bar', name: 'C', x: [1, 2, 3, 4], y: [10, 40, 20, 50], yaxis: 'y2', width: 0.3 }], layout: y2Layout({ hovermode: 'x' }) } },
  { id: 'y2-only', title: '`yaxis2` alone', note: 'nothing on `y`', props: { data: twoAxisLines.slice(1), layout: y2Layout({ hovermode: 'closest' }, spiked('data')) } },
  // --- step lines, marker opacity, patterns, `barnorm` ---
  { id: 'steps-closest', title: "`line.shape: 'hvh'`, 'closest'", note: 'the points are hovered, not the steps', props: { data: lineData.map(t => ({ ...t, line: { ...(t as { line?: object }).line, shape: 'hvh' } })), layout: layout({ hovermode: 'closest' }) } },
  { id: 'marker-opacity-x-unified', title: "`marker.opacity`, 'x unified'", note: 'also in the rows; at least 0.2', props: { data: markers(lineData).map((t, k) => ({ ...t, marker: { size: 10, opacity: k ? 0.5 : 0.1 } })), layout: layout({ hovermode: 'x unified' }) } },
  { id: 'barnorm-x-unified', title: "`barnorm: 'percent'`, 'x unified'", note: 'the shares, as labels', props: { data: barData, layout: layout({ hovermode: 'x unified', barmode: 'stack', barnorm: 'percent', yaxis: { hoverformat: '.1f' } }) } },
  { id: 'barnorm-closest', title: "`barnorm: 'fraction'`, 'closest'", note: '', props: { data: barData, layout: layout({ hovermode: 'closest', barmode: 'stack', barnorm: 'fraction' }) } },
  {
    id: 'pattern-x-unified',
    title: "`marker.pattern`, 'x unified'",
    note: 'hatched swatches; a transparent bar with a pattern',
    props: {
      data: [
        { type: 'bar', name: 'Actual', x: [1, 2, 3, 4, 5], y: [3, 5, 2, 6, 4], marker: { color: '#EF553B' } },
        { type: 'bar', name: 'Projected', x: [1, 2, 3, 4, 5], y: [1, 1, 2, 2, 3], marker: { color: 'transparent', pattern: { shape: '/', size: 6, solidity: 0.5, fgcolor: '#EF553B' } } },
        { type: 'bar', name: 'Overlaid', x: [1, 2, 3, 4, 5], y: [2, 2, 1, 1, 2], marker: { color: '#636EFA', pattern: { shape: ['x', '', 'x', '', 'x'], fillmode: 'overlay' } } },
      ],
      layout: layout({ hovermode: 'x unified', barmode: 'stack' }),
    },
  },
  // --- panels on `xaxis2` / `yaxis2`, each axis with a `domain` ---
  {
    id: 'subplots-tomat',
    title: "heatmap with marginals, 'closest' (tomat JointHistPlot)",
    note: 'the heatmap on `x` / `y`, bars on `x` / `y2` above it, horizontal bars on `x2` / `y` beside it: each panel hovers its own trace; nothing in the corner or the gaps',
    props: { data: subplot('heatmap with marginals').data, layout: layout({ ...subplot('heatmap with marginals').layout }) },
  },
  {
    id: 'subplots-side-x-spikes',
    title: "panels side by side, 'x', spikes",
    note: "lines on `x` / `y`, bars on `x2` / `y`: each panel's own trace and x label; `x` and `x2` spikes across their own panel, `y`'s across both",
    props: {
      data: subplot('side by side').data,
      layout: layout({ ...subplot('side by side').layout, hovermode: 'x', xaxis: { ...subplot('side by side').layout.xaxis, ...spiked('data') }, xaxis2: { ...subplot('side by side').layout.xaxis2, ...spiked('data') }, yaxis: spiked('data') }),
    },
  },
  {
    id: 'subplots-grid-x-unified-axis',
    title: "2×2 grid, 'x unified', `hoversubplots: 'axis'`",
    note: "the panels along the hovered one's x axis: `x`'s two, or `x2`'s one; nothing over the empty corner",
    props: { data: subplot('2×2 grid').data, layout: { ...subplot('2×2 grid').layout, hovermode: 'x unified', hoversubplots: 'axis' } },
  },
  {
    id: 'subplots-grid-x',
    title: "2×2 grid, 'x'",
    note: "default `hoversubplots: 'overlaying'`: the hovered panel's trace only",
    props: { data: subplot('2×2 grid').data, layout: { ...subplot('2×2 grid').layout, hovermode: 'x' } },
  },
  // --- stacked panels (a `yaxis2` without `overlaying`) ---
  {
    id: 'stacked-x-unified-axis',
    title: "stacked panels, 'x unified', `hoversubplots: 'axis'`",
    note: "hbt CrowdingChart: the band's copies skip hover, so hovering the band lists the main panel's points; nothing in the gap",
    props: { data: crowding().data, layout: layout({ ...crowding().layout, height: 360, hovermode: 'x unified', hoversubplots: 'axis' }) },
  },
  {
    id: 'stacked-x-unified',
    title: "stacked panels, 'x unified'",
    note: "default `hoversubplots: 'overlaying'`: the band hovers only its own (skipped) copies, so nothing",
    props: { data: crowding().data, layout: layout({ ...crowding().layout, height: 360, hovermode: 'x unified' }) },
  },
  {
    id: 'stacked-x-spikes',
    title: "stacked panels, 'x', `'axis'`, spikes",
    note: "a line in each panel, labels each at its own panel; `x` spikes across both panels, `y` spikes to each panel's axis",
    props: {
      data: [
        { type: 'scatter', mode: 'lines+markers', name: 'Low', x, y: x.map(v => 3 + (v % 4)) },
        { type: 'scatter', mode: 'lines+markers', name: 'High', x, y: x.map(v => 1000 * (2 + (v % 3))), yaxis: 'y2' },
      ],
      layout: layout({
        height: 360,
        hovermode: 'x',
        hoversubplots: 'axis',
        xaxis: spiked('data'),
        yaxis: { domain: [0, 0.55], ...spiked('data') },
        yaxis2: { domain: [0.65, 1], ...spiked('cursor') },
      }),
    },
  },
  {
    id: 'stacked-closest',
    title: "stacked panels, 'closest'",
    note: "each panel's own points; `'axis'` doesn't apply to 'closest'",
    props: {
      data: [
        { type: 'scatter', mode: 'lines+markers', name: 'Low', x, y: x.map(v => 3 + (v % 4)) },
        { type: 'scatter', mode: 'lines+markers', name: 'High', x, y: x.map(v => 1000 * (2 + (v % 3))), yaxis: 'y2' },
      ],
      layout: layout({ height: 360, hovermode: 'closest', hoversubplots: 'axis', yaxis: { domain: [0, 0.55] }, yaxis2: { domain: [0.65, 1] } }),
    },
  },
  // --- `unifiedHoverY` ---
  { id: 'pinned-x-unified', title: '`unifiedHoverY={24}`', note: 'the box keeps its top at 24px while the bars differ in height', props: { data: barData, layout: layout({ hovermode: 'x unified', barmode: 'stack' }), unifiedHoverY: 24 } },
  // --- household-vehicles ---
  ...HHVS_VIEWS.map(view => ({
    id: `hhvs-${view}`,
    title: `household-vehicles Explorer, view \`${view}\``,
    note: `Explorer's exact \`<Plot>\` props (${view === 'pcap' ? "'closest', `%{x}` in `<extra>`" : "'x unified', stacked, theme `hoverlabel`"}), ${HHVS_WIDTH}px wide`,
    props: hhvsProps(view),
    width: HHVS_WIDTH,
  })),
]
