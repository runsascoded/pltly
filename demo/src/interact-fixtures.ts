// Fixtures for the backend interaction-parity page (`svg-interact.tsx`) and spec
// (`e2e/svg-interaction-parity.spec.ts`): `<Plot>` props rendered by both backends.
import type { PlotProps, XRange, XRangeInput } from 'pltly/react'
import type { CellRef, HoverCrossStyle, LegendItemRenderer, PointRef } from 'pltly/svg'
import { chipItem } from './legend-chips'
import { lineData, shadowData, recolorData, multiData, barData, baseLayout } from './fixtures'
import { HHVS_WIDTH, hhvsProps } from './hhvs-fixtures'
import { interestPriority, type LabelCoverage, type TableCell } from 'pltly/core'
import { barLabels } from 'pltly/plotly'

export interface InteractFixture {
  id: string
  title: string
  note: string
  props: Omit<PlotProps, 'backend' | 'onActiveTraceChange'>
  /** Container width (default 600). */
  width?: number
  /** Shows SVG-only layout keys, which plotly ignores: the backends differ on purpose, so the parity spec skips it. */
  svgOnly?: true
  /** Drawn with a custom legend (HTML buttons) and `useTraceHighlight`'s `highlight`, in place of the plot's legend. */
  /** The page's own legend, `highlight` driving the fade: buttons, or (`'targets'`) `<LegendItem>`s whose swatch toggles
   *  the trace (`hiddenTraces`) and whose label pins it */
  customLegend?: true | 'targets'
  /** Custom legend items (`SvgBackend`'s `legendItem`; SVG only). */
  legendItem?: LegendItemRenderer
  /** `legendButtons` (SVG only): an eye that shows or hides each item, and an "align" button that's the page's (its
   *  state the panel's: one item at a time, pressed); the label acts as it */
  legendButtons?: true
  /** The props after the panel's "next" button is pressed `n` times (an app changing them after mount). */
  next?: (props: InteractFixture['props'], n: number) => InteractFixture['props']
  /** Each render passes `data` as a new array, as an app writing it inline does. */
  inlineData?: true
  /** Logs `onLegendItem` and `onHiddenTracesChange` (`window.legendItemLogs`, and under the plot) */
  legendEvents?: true
  /** Logs `onColorbarHover` (`window.colorbarLogs`, and under the plot) */
  colorbarEvents?: true
  /** A part whose clicks are the app's: `onLegendItem` returns `false` for them (with `legendEvents`) */
  legendVeto?: 'swatch' | 'label'
  /** `onError` as `props` has it (pltly's default, or `false`), not the panel's logger. */
  ownOnError?: true
  /** A controlled x range (`xRange` / `onXRangeChange`): the panel keeps it in its state, from `initial`, and sets it to
   *  what `onXRangeChange` asks for, through `snap` (the app's own rule) if given. */
  xRange?: { initial: XRangeInput | null, snap?: (range: XRange | null) => XRangeInput | null }
  /** The app keeps the pinned heatmap cell and points (`pinnedCell` / `pinnedPoints`, `on…Change`): the panel sets
   *  them to what's asked, and "next" (which re-lays the cells out) moves them with their day (`shift`, `shiftPoint`) */
  pin?: { shift: (cell: CellRef) => CellRef, shiftPoint: (point: PointRef) => PointRef }
  /** The app keeps a heatmap's picked rows and columns (`picks` / `onPicksChange`), and logs `onBandHover` */
  picks?: true
  /** The app keeps the dock's pinned x (`pinnedX` / `onPinnedXChange`): the panel sets it to what's asked, through
   *  `snap` (the app's own rule), and a button pins `button` */
  pinX?: { snap: (x: TableCell) => TableCell, button: TableCell }
  /** The app keeps whether `datatable`'s table shows (`open` / `onOpenChange`), and has a button of its own for it */
  tableOpen?: true
}

/** plotly's legend treats a second click within `doubleClickDelay` (default 300ms) as a double-click;
 *  a short delay lets the parity spec click different items in quick succession. The SVG backend
 *  has no double-click timer (`config.doubleClickDelay` is a no-op there). */
const config = { doubleClickDelay: 50 }

/** Two traces on `y`, one on `y2`. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const dualAxisData: any[] = [
  { type: 'bar', name: 'A', x: [1, 2, 3, 4, 5], y: [5, 7, 4, 8, 6] },
  { type: 'scatter', mode: 'lines+markers', name: 'B', x: [1, 2, 3, 4, 5], y: [3, 4, 6, 5, 7] },
  { type: 'scatter', mode: 'lines+markers', name: 'C', x: [1, 2, 3, 4, 5], y: [120, 310, 240, 405, 380], yaxis: 'y2' },
]
const dualAxisLayout = {
  ...baseLayout,
  margin: { l: 60, r: 130, t: 20, b: 40 },
  legend: { x: 1.15 },
  yaxis: { title: { text: 'Left' } },
  yaxis2: { overlaying: 'y', side: 'right', title: { text: 'Right' } },
} as const

/** crashes' "Last 12 Months", monthly: a line per 12-month window, each in its calendar year's color (`line.segments`:
 *  the year before's to Jan 1, its own after), the windows drawn over the latest's months. */
const MONTHS_12 = Array.from({ length: 12 }, (_, i) => `${i < 6 ? 2025 : 2026}-${String((i + 6) % 12 + 1).padStart(2, '0')}-01`)
const YEAR_COLORS: Record<number, string> = { 2024: '#4292c6', 2025: '#08519c', 2026: '#e6550d' }
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const segmentsData: any[] = [2025, 2026].map((year, j) => ({
  type: 'scatter',
  mode: 'lines+markers',
  name: `'${String(year).slice(2)}`,
  x: MONTHS_12,
  y: MONTHS_12.map((_, i) => Math.round((i + 1) * (48 + 6 * j) + 10 * Math.sin(i + j))),
  line: { color: YEAR_COLORS[year], width: 3, segments: [{ x: MONTHS_12[0], color: YEAR_COLORS[year - 1] }, { x: '2026-01-01', color: YEAR_COLORS[year] }] },
}))

/** A dashed line at the mean of the active trace's `y` (or, with none active, `fallback`'s). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const avgLine = (extra: Record<string, unknown>, fallback: (all: any[]) => number[]): PlotProps['linkedTraces'] => (active, all) => {
  if (!all.length) return []
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const a = active as any
  const ys: number[] = a ? a.y : fallback(all)
  const avg = ys.reduce((s, v) => s + v, 0) / ys.length
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const xs: number[] = (all[0] as any).x
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return [{ type: 'scatter', mode: 'lines', name: a ? `${a.name} avg` : 'avg', x: xs, y: xs.map(() => avg), showlegend: false, line: { color: '#000000', width: 2, dash: 'dash' }, ...extra } as any]
}

/** Zoom left on where `<Plot>`'s mobile layout would turn it off (an app's own `dragmode` and `fixedrange`). */
const TOUCH_ZOOM_LAYOUT = { ...baseLayout, dragmode: 'zoom', xaxis: { fixedrange: false }, yaxis: { fixedrange: false } }

/** tomat's JointHistPlot layout: points on `x` / `y` (`y` anchored to `x`'s scale), counts along x above them (`x` /
 *  `y2`) and along y beside them (`x2` / `y`, horizontal bars). */
const jointPts = Array.from({ length: 40 }, (_, i) => 5 + (i * 37) % 50)
const jointBins = [5, 15, 25, 35, 45, 55]
const jointData = [
  { type: 'scatter' as const, mode: 'markers' as const, name: 'joint', x: jointPts, y: jointPts.map((x, i) => 0.9 * x + 3 + ((i * 13) % 9) - 4) },
  { type: 'bar' as const, name: 'along x', x: jointBins, y: [3, 6, 9, 8, 5, 2], xaxis: 'x', yaxis: 'y2' },
  { type: 'bar' as const, name: 'along y', x: [4, 7, 9, 7, 4, 1], y: jointBins, orientation: 'h' as const, xaxis: 'x2', yaxis: 'y' },
]
const jointLayout = {
  ...baseLayout,
  height: 420,
  xaxis: { domain: [0, 0.78], range: [0, 60] },
  yaxis: { domain: [0, 0.78], range: [0, 60], scaleanchor: 'x', scaleratio: 1 },
  xaxis2: { domain: [0.82, 1] },
  yaxis2: { domain: [0.82, 1] },
}

// crashes' NJ DOT crashes, by severity and by county (`uniformScope`)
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
// A town's traffic deaths, by victim type (crashes' Wanaque): most years one, or none (`stackTotals`)
const TOWN_YEARS = Array.from({ length: 18 }, (_, i) => 2008 + i)
const TOWN_DEATHS: [string, number[]][] = [
  ['Driver', [1, 0, 1, 1, 0, 2, 0, 1, 0, 1, 1, 0, 1, 0, 2, 1, 0, 1]],
  ['Passenger', [0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]],
  ['Pedestrian', [0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0]],
  ['Cyclist', [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]],
]

const FIXTURE_LIST: InteractFixture[] = [
  { id: 'default-fade', title: 'Default opacity fade', note: 'no styles: inactive traces fade to opacity 0.3', props: { data: lineData, layout: baseLayout } },
  {
    id: 'item-click-off',
    title: '`legend.itemclick: false`',
    note: 'clicking an entry pins nothing; hovering still fades',
    props: { data: lineData, layout: { ...baseLayout, legend: { ...baseLayout.legend, itemclick: false } } },
  },
  {
    id: 'line-emphasis',
    title: 'activeStyle / inactiveStyle',
    note: 'active line width 5; inactive grey width 1',
    props: { data: lineData, layout: baseLayout, activeStyle: () => ({ line: { width: 5 } }), inactiveStyle: () => ({ line: { color: '#bbb', width: 1 } }) },
  },
  { id: 'fade-opacity', title: 'fadeOpacity', note: '`fadeOpacity: 0.5`', props: { data: lineData, layout: baseLayout, fadeOpacity: 0.5 } },
  { id: 'shadow-fade', title: 'Shadow traces (one visible member)', note: 'hover C: all three B segments fade', props: { data: shadowData, layout: baseLayout } },
  { id: 'shadow-recolor', title: 'Different-color shadow', note: 'hover Q: P and its lighter-blue shadow fade', props: { data: recolorData, layout: baseLayout } },
  { id: 'shadow-multi', title: 'Color-disambiguated shadows', note: 'hover TL: VL + VL-old fade, TL + TL-old stay', props: { data: multiData, layout: baseLayout } },
  { id: 'bar-fade', title: 'Bars: fade', note: 'inactiveStyle opacity 0.3', props: { data: barData, layout: baseLayout, inactiveStyle: () => ({ opacity: 0.3 }) } },
  {
    id: 'bar-active-width',
    title: 'Bars: active width',
    note: 'active trace `width: 0.25` (axis ranges stay pinned, as plotly pins them after a restyle)',
    props: { data: barData, layout: baseLayout, activeStyle: () => ({ width: 0.25 }), inactiveStyle: () => ({ opacity: 0.3 }) },
  },
  {
    id: 'bar-active-wide',
    title: 'Bars: active width beyond the autorange',
    note: 'active trace `width: 1.6` would widen the x autorange; plotly pins the ranges after the restyle, so the axes stay put',
    props: { data: barData, layout: baseLayout, activeStyle: () => ({ width: 1.6 }) },
  },
  {
    id: 'linked-fade',
    title: '`linkedTraces`, fading',
    note: "a dashed line at the active trace's mean (else A's); `hoverinfo: 'skip'`, so the fade leaves it alone",
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    props: { data: lineData, layout: baseLayout, linkedTraces: avgLine({ hoverinfo: 'skip' }, (all: any[]) => all[0].y) },
  },
  {
    id: 'linked-hide',
    title: "`linkedTraces`, `soloMode: 'hide'`",
    note: "stacked bars; a dashed line at the active trace's mean, else the stacks'. It isn't hidden, and the y axis autoranges over it",
    props: {
      data: barData,
      layout: { ...baseLayout, barmode: 'stack' },
      soloMode: 'hide',
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      linkedTraces: avgLine({}, (all: any[]) => all[0].x.map((_: number, i: number) => all.reduce((s, t) => s + t.y[i], 0))),
    },
  },
  {
    id: 'pan-x',
    title: "`dragmode: 'pan'`, x only",
    note: 'drag the plot area: x pans, y stays (`yaxis.fixedrange`); `onRelayout` gets the new range; double-click resets',
    props: { data: lineData, layout: { ...baseLayout, dragmode: 'pan', yaxis: { fixedrange: true } } },
  },
  {
    id: 'pan-uirevision',
    title: "`dragmode: 'pan'`, x only, then y's `uirevision` and range change",
    note: "pan x, then press \"next\": y's `uirevision` and `range` change (ctbk's filter toggles), and the x pan stays, as plotly scopes `uirevision` per axis",
    props: { data: lineData, layout: { ...baseLayout, dragmode: 'pan', uirevision: 'static', yaxis: { fixedrange: true, uirevision: 0 } } },
    next: (props, n) => ({ ...props, layout: { ...props.layout, yaxis: { fixedrange: true, uirevision: n, range: [-5, 30] } } }),
  },
  {
    id: 'zoom-loading',
    title: 'a loading state, then data (the development `pan` note)',
    note: "first empty (no data, `layout: {}`), as an app's loading state draws it; \"next\" gives it data and a title. Without `pan`, a development build notes it once it has data, by its title",
    svgOnly: true,
    props: { data: [], layout: {} },
    next: props => ({ ...props, data: lineData, layout: { ...baseLayout, title: { text: 'Loaded' } } }),
  },
  {
    id: 'zoom',
    title: "box zoom (plotly's default `dragmode`)",
    note: 'drag a box: both axes zoom to it; a drag mostly along x zooms x only (the box spans the height); double-click autoranges',
    props: { data: lineData, layout: baseLayout },
  },
  {
    id: 'zoom-wheel',
    title: 'wheel zoom: `config.scrollZoom`',
    note: "the wheel zooms both axes about the pointer, each step at once; `onRelayout` gets the ranges once the wheel stops (plotly's 50ms)",
    props: { data: lineData, layout: { ...baseLayout, dragmode: 'pan' }, config: { scrollZoom: true } },
  },
  {
    id: 'zoom-wheel-x',
    title: 'wheel zoom on a controlled x range, y fixed (awair)',
    note: "`scrollZoom` with `xRange` / `onXRangeChange` and a `fixedrange` y: the wheel asks for an x range, which the app passes back",
    props: { data: lineData, layout: { ...baseLayout, dragmode: 'pan', yaxis: { fixedrange: true } }, config: { scrollZoom: true } },
    xRange: { initial: [2, 8] },
  },
  {
    id: 'zoom-touch',
    title: 'box zoom an app keeps on touch devices (SVG only)',
    note: "`dragmode: 'zoom'` and `fixedrange: false`, over `<Plot>`'s mobile layout (which turns dragging off on touch-primary devices). A swipe over the plot still scrolls the page; the mouse zooms. plotly's touch drags zoom",
    svgOnly: true,
    props: { data: lineData, layout: TOUCH_ZOOM_LAYOUT },
  },
  {
    id: 'zoom-touch-drag',
    title: 'box zoom by touch too: `config.touchDrag` (SVG only)',
    note: "pltly's `touchDrag` (`touch: 'drag'`): a touch drag zooms, as the mouse's does, instead of scrolling the page. The layout is plotly's default (`dragmode: 'zoom'`): with touch opted into, `<Plot>`'s mobile layout doesn't turn dragging off",
    svgOnly: true,
    props: { data: lineData, layout: baseLayout, config: { touchDrag: true } as PlotProps['config'] },
  },
  {
    id: 'touch-scrub',
    title: "touch scrub and pinch: `config.touch: 'scrub'` (SVG only; awair)",
    note: "on a touch device: drag one finger sideways to move the hover (it stays when you lift); swipe up / down to scroll the page; two fingers pan and pinch x (a controlled range, y fixed); double-tap to autorange",
    svgOnly: true,
    props: { data: lineData, layout: { ...baseLayout, hovermode: 'x unified', yaxis: { fixedrange: true } }, config: { touch: 'scrub' } as PlotProps['config'] },
    xRange: { initial: [2, 8] },
  },
  {
    id: 'pan-bounds',
    title: '`minallowed` / `maxallowed`: a pan stops at the data, a zoom out goes no further (SVG only)',
    note: "x shows 3–6 of the data's 1–10. Drag the plot area far either way: x stops at 1 or 10 while you drag (no snap back when you let go). The wheel zooms out to 1–10 at most",
    svgOnly: true,
    props: { data: lineData, layout: { ...baseLayout, dragmode: 'pan', xaxis: { range: [3, 6], minallowed: 1, maxallowed: 10 }, yaxis: { fixedrange: true } }, config: { scrollZoom: true } },
  },
  {
    id: 'touch-scrub-bounds',
    title: "`minallowed` / `maxallowed` with `touch: 'scrub'` (SVG only; crashes' /days)",
    note: "on a touch device: two fingers pan x, stopping at the data's 1 or 10; a pinch out goes no further than 1–10, and at an edge it zooms about the edge. A controlled x range (3–6 to start)",
    svgOnly: true,
    props: { data: lineData, layout: { ...baseLayout, hovermode: 'x unified', xaxis: { minallowed: 1, maxallowed: 10 }, yaxis: { fixedrange: true } }, config: { touch: 'scrub' } as PlotProps['config'] },
    xRange: { initial: [3, 6] },
  },
  {
    id: 'touch-pan',
    title: "touch pan: `config.touch: 'pan'` (SVG only; crashes' /days)",
    note: "on a touch device: one finger sideways pans x (stopping at the data's 1 or 10); swipe up / down to scroll the page; two fingers zoom x about where they began, without panning; a long press, then a drag, moves the hover (it stays when you lift); double-tap to autorange. A controlled x range (3–6 to start)",
    svgOnly: true,
    props: { data: lineData, layout: { ...baseLayout, hovermode: 'x unified', xaxis: { minallowed: 1, maxallowed: 10 }, yaxis: { fixedrange: true } }, config: { touch: 'pan' } as PlotProps['config'] },
    xRange: { initial: [3, 6] },
  },
  {
    id: 'zoom-date',
    title: 'box zoom on a date axis',
    note: "`onRelayout` gets the x range as date strings, as plotly's does",
    props: {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      data: lineData.map((t: any) => ({ ...t, x: t.x.map((v: number) => `2024-01-${String(v).padStart(2, '0')}`) })),
      layout: { ...baseLayout, dragmode: 'zoom' },
    },
  },
  {
    id: 'zoom-y2',
    title: 'box zoom, `yaxis` fixed, `yaxis2` not',
    note: "a vertical drag zooms `yaxis2` only (path's EntriesVsExits: its wrapper fixes x and y)",
    props: { data: dualAxisData, layout: { ...dualAxisLayout, xaxis: { fixedrange: true }, yaxis: { ...dualAxisLayout.yaxis, fixedrange: true } } },
  },
  ...(['zoom', 'pan'] as const).map(dragmode => ({
    id: `${dragmode}-stacked`,
    title: `${dragmode === 'zoom' ? 'box zoom' : "`dragmode: 'pan'`"}, stacked panels`,
    note: "a `yaxis2` without `overlaying`, a band above: a drag in a panel moves x and that panel's y axis, by that panel's size; a double-click resets them",
    props: {
      data: [lineData[0], { ...lineData[1], yaxis: 'y2' }],
      layout: { ...baseLayout, height: 320, dragmode, yaxis: { domain: [0, 0.55] }, yaxis2: { domain: [0.65, 1], anchor: 'x' } },
    },
  })),
  ...(['zoom', 'pan'] as const).map(dragmode => ({
    id: `${dragmode}-joint`,
    title: `${dragmode === 'zoom' ? 'box zoom' : "`dragmode: 'pan'`"}, \`scaleanchor\` and marginal panels (tomat JointHistPlot)`,
    note: "`y` anchored to `x`'s scale, marginals on `x` / `y2` and `x2` / `y`: a box in the main panel keeps its aspect (it zooms both axes, or neither); one in a marginal zooms its own axes, and the main panel's other axis with them, about its center; a double-click resets the group",
    props: { data: jointData, layout: { ...jointLayout, dragmode }, config: { scrollZoom: true } },
  })),
  {
    id: 'zoom-linked',
    title: 'box zoom, `xaxis2` anchored to `xaxis`\'s scale (panels side by side)',
    note: 'a box in the left panel zooms `x` and `y`; `x2` zooms with `x`, by the same factor, about its center',
    props: {
      data: [lineData[0], { ...lineData[1], xaxis: 'x2' }],
      layout: { ...baseLayout, height: 300, xaxis: { domain: [0, 0.45] }, xaxis2: { domain: [0.55, 1], scaleanchor: 'x' } },
    },
  },
  ...(['reset+autosize', 'reset', 'autosize', false] as const).map(doubleClick => ({
    // (not `reset+autosize`: a `+` in the URL reads as a space)
    id: `dblclick-${doubleClick === 'reset+autosize' ? 'default' : doubleClick || 'off'}`,
    title: `\`config.doubleClick: ${doubleClick === false ? 'false' : `'${doubleClick}'`}\``,
    note: 'x has a range in the layout, y autoranges: zoom, then double-click twice',
    props: { data: lineData, layout: { ...baseLayout, xaxis: { range: [2, 8] } }, config: { doubleClick } },
  })),
  {
    id: 'x-range',
    title: 'a controlled x range (`xRange`), snapped to whole numbers',
    note: "pan x (`yaxis.fixedrange`): `onXRangeChange` gets the range the pan asks for, and the app snaps it to whole numbers, which the axis shows; a double-click asks for `null` (autorange)",
    props: { data: lineData, layout: { ...baseLayout, dragmode: 'pan', yaxis: { fixedrange: true } } },
    xRange: { initial: [2, 8], snap: r => r && [Math.round(r[0] as number), Math.round(r[1] as number)] },
  },
  {
    id: 'x-range-kept',
    title: 'a controlled x range the app keeps',
    note: "the app keeps `[2, 8]` whatever `onXRangeChange` asks for (ctbk's clamp to its data): after a pan, the axis goes back to it. On plotly, without a new `uirevision`, the pan would stay",
    props: { data: lineData, layout: { ...baseLayout, dragmode: 'pan', uirevision: 'static', yaxis: { fixedrange: true } } },
    xRange: { initial: [2, 8], snap: () => [2, 8] },
  },
  {
    id: 'x-range-y',
    title: 'a controlled x range, y pans too and has a range in the layout',
    note: "double-click without panning: x asks for `null`, and y goes back to the layout's range, as plotly's `'reset+autosize'` does with x counted as moved (it has no range of its own)",
    props: { data: lineData, layout: { ...baseLayout, dragmode: 'pan', yaxis: { range: [0, 20] } } },
    xRange: { initial: [2, 8] },
  },
  {
    id: 'x-range-home',
    title: "a controlled x range with a home: the layout's own `xaxis.range`",
    note: "double-click: x asks for its home, [3, 7] (as an uncontrolled axis goes back to its range); again, at home, for `null` (autorange, plotly's `'reset+autosize'`); again, for home",
    props: { data: lineData, layout: { ...baseLayout, dragmode: 'pan', xaxis: { range: [3, 7] }, yaxis: { fixedrange: true } } },
    xRange: { initial: [2, 8] },
  },
  {
    id: 'x-range-auto',
    title: 'a controlled x range, autoranged (`null`)',
    note: "hover the legend: the fade pins plotly's autoranged axes (a `Plotly.relayout` of pltly's), which isn't a pan, so `onXRangeChange` isn't called",
    props: { data: lineData, layout: baseLayout },
    xRange: { initial: null },
  },
  {
    id: 'x-range-date',
    title: 'a controlled x range on a date axis, box zoom',
    note: '`xRange` as `Date`s; a box zoom along x asks for `Date`s, which the app passes back',
    props: {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      data: lineData.map((t: any) => ({ ...t, x: t.x.map((v: number) => `2024-01-${String(v).padStart(2, '0')}`) })),
      layout: { ...baseLayout, yaxis: { fixedrange: true } },
    },
    xRange: { initial: [new Date(2024, 0, 2), new Date(2024, 0, 9)] },
  },
  {
    id: 'pan-date',
    title: "`dragmode: 'pan'` on a date axis, both axes",
    note: "`onRelayout` gets the x range as date strings, as plotly's does",
    props: {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      data: lineData.map((t: any) => ({ ...t, x: t.x.map((v: number) => `2024-01-${String(v).padStart(2, '0')}`) })),
      layout: { ...baseLayout, dragmode: 'pan' },
    },
  },
  { id: 'hide-lines', title: "soloMode: 'hide' (lines)", note: 'non-active traces become legendonly; y autoranges over the rest', props: { data: lineData, layout: baseLayout, soloMode: 'hide' } },
  {
    id: 'hide-bars-stacked',
    title: "soloMode: 'hide' (stacked bars, pinned y range)",
    note: 'solo overrides the pinned `yaxis.range` with autorange',
    props: { data: barData, layout: { ...baseLayout, barmode: 'stack', yaxis: { autorange: false, range: [0, 50] } }, soloMode: 'hide' },
  },
  {
    id: 'annotation-events',
    title: 'Annotation events',
    note: 'the boxed `1` captures events and has a `hovertext` label; the other annotation lets the plot hover through',
    props: {
      data: lineData,
      layout: {
        ...baseLayout,
        annotations: [
          { xref: 'paper', yref: 'paper', x: 0.2, y: 0.8, text: 'plain', showarrow: false },
          { xref: 'paper', yref: 'paper', x: 0.5, y: 0.5, text: '1', showarrow: false, bordercolor: '#a67c1a', borderwidth: 1, borderpad: 6, bgcolor: '#fff', hovertext: 'A note<br>on two lines', captureevents: true },
        ],
      },
    },
  },
  {
    id: 'custom-legend',
    title: '`highlight`: a custom legend (`useTraceHighlight`)',
    note: "the buttons drive the fade (`fadeTraces`: faded line colors, 0.7 for a hovered trace while another is pinned); the plot's own legend is off",
    customLegend: true,
    props: { data: lineData, layout: { ...baseLayout, showlegend: false } },
  },
  {
    id: 'custom-legend-targets',
    title: '`<LegendItem onTarget>`: an HTML legend whose swatch and label act apart',
    note: "the swatch toggles the trace (`hiddenTraces`, a hollow swatch), the label pins it (`useTraceHighlight`); a tab stop each: focus hovers the label, Enter / Space click it, Shift+Enter / Space the swatch",
    customLegend: 'targets',
    legendEvents: true,
    props: { data: lineData, layout: { ...baseLayout, showlegend: false } },
  },
  {
    id: 'custom-legend-axis',
    title: '`highlight` with `fadeInactiveAxis`',
    note: "the custom legend's active trace fades the other y axis",
    customLegend: true,
    props: { data: dualAxisData, layout: { ...dualAxisLayout, showlegend: false }, fadeInactiveAxis: true },
  },
  {
    id: 'custom-legend-items',
    title: 'Custom legend items, `legendItem` (SVG only)',
    note: "chips drawn by the app (demo/src/legend-chips.tsx), laid out as plotly's items would be; hover, pin and fade are pltly's, and each chip shows its state",
    svgOnly: true,
    legendItem: chipItem,
    // (`default-fade`'s props, which e2e compares it with)
    props: { data: lineData, layout: baseLayout },
  },
  {
    id: 'dual-axis-sync',
    title: "Second y axis: `tickmode: 'sync'`",
    note: "the right axis's ticks are where the left one's are (plotly labels them with whatever values fall there); pick `syncround` to stretch its range until those are round, its zero at the left one's",
    props: { data: dualAxisData, layout: { ...dualAxisLayout, yaxis: { ...dualAxisLayout.yaxis, rangemode: 'tozero' }, yaxis2: { ...dualAxisLayout.yaxis2, rangemode: 'tozero', tickmode: 'sync' } } },
  },
  {
    id: 'dual-axis-syncround',
    title: "Second y axis: `tickmode: 'sync'`, `syncround` (SVG only)",
    note: 'round values at the shared ticks (steps of 1, 2, 2.5 or 5 × 10ⁿ), both zeros together',
    svgOnly: true,
    props: { data: dualAxisData, layout: { ...dualAxisLayout, yaxis: { ...dualAxisLayout.yaxis, rangemode: 'tozero' }, yaxis2: { ...dualAxisLayout.yaxis2, rangemode: 'tozero', tickmode: 'sync', syncround: true } } },
  },
  {
    id: 'line-segments',
    title: '`line.segments`: one line, two colors (SVG only)',
    note: "each line takes the year before's color to Jan 1 (dotted), its own after; one trace still: one hover row either side of Jan 1, in that side's color, and the legend lights up the whole line",
    svgOnly: true,
    props: {
      data: segmentsData,
      layout: {
        ...baseLayout,
        hovermode: 'x unified',
        shapes: [{ type: 'line', xref: 'x', yref: 'paper', x0: '2026-01-01', x1: '2026-01-01', y0: 0, y1: 1, line: { color: '#888', width: 1, dash: 'dot' } }],
      },
    },
  },
  { id: 'dual-axis-fade', title: '`fadeInactiveAxis`', note: "hover C: the left axis's labels, title and gridlines fade; A or B: the right one's", props: { data: dualAxisData, layout: dualAxisLayout, fadeInactiveAxis: true } },
  {
    id: 'dual-axis-emphasis',
    title: 'Second y axis: large active markers',
    note: "active lines' `marker.size: 40` would widen their axis's autorange; the axes stay put",
    props: { data: dualAxisData, layout: dualAxisLayout, activeStyle: (t: { type?: string }) => t.type === 'scatter' ? { marker: { size: 40 } } : {} },
  },
  { id: 'dual-axis-hide', title: "Second y axis: `soloMode: 'hide'`", note: 'each axis autoranges over what is left on it', props: { data: dualAxisData, layout: dualAxisLayout, soloMode: 'hide' } },
  {
    id: 'tall-legend',
    title: 'A legend taller than the plot',
    note: 'scrolls by wheel, swipe, or its scrollbar; entries keep hovering and pinning. At either end, the page scrolls',
    props: { data: Array.from({ length: 26 }, (_, i) => ({ type: 'scatter', mode: 'lines', name: `${2001 + i}`, x: [1, 2, 3], y: [i, i + 3, i + 1] })), layout: { ...baseLayout, legend: {} } },
  },
  crowdedBars(),
  crowdedBars(-1),
  byMonth(8, 'highs'),
  byMonth(26, 'all', 7),
  uniformScope('severity', 'plot'),
  uniformScope('severity', 'trace'),
  uniformScope('county', 'trace'),
  stackTotals(),
  datatable(),
  datatableOpen(),
  ...dock(),
  ...hoverDefaults(),
  ...legendTargetFixtures(),
  byMonthMeans(),
  byMonthTrailing(),
  barLabelsPosition(),
  hoverTitleTotal(),
  {
    id: 'tall-legend-end',
    title: "A legend taller than the plot, `scrollstart: 'end'` (SVG only)",
    note: 'starts scrolled to the last entries (the latest years); plotly ignores `scrollstart`',
    svgOnly: true,
    props: { data: Array.from({ length: 26 }, (_, i) => ({ type: 'scatter', mode: 'lines', name: `${2001 + i}`, x: [1, 2, 3], y: [i, i + 3, i + 1] })), layout: { ...baseLayout, legend: { scrollstart: 'end' } } },
  },
  {
    id: 'tall-legend-shrink',
    title: "A legend taller than the plot, `overflow: 'shrink'` (SVG only)",
    note: '14 entries: tighter rows and a smaller font, so all fit without scrolling; plotly ignores `overflow`',
    svgOnly: true,
    props: { data: Array.from({ length: 14 }, (_, i) => ({ type: 'scatter', mode: 'lines', name: `${2013 + i}`, x: [1, 2, 3], y: [i, i + 3, i + 1] })), layout: { ...baseLayout, legend: { overflow: 'shrink' } } },
  },
  ...([
    ['lines', 'lines', 14, undefined],
    ['bars', 'bars', 10, undefined],
    ['balanced', 'lines', 14, 'balanced'],
    ['fill', 'lines', 14, 'fill'],
  ] as const).map(([id, kind, itemwidth, rows]): InteractFixture => ({
    id: `narrow-legend-${id}`,
    title: `A year legend on a phone: narrow ${kind} symbols${rows ? `, \`rows: '${rows}'\`` : ''} (SVG only)`,
    note: `412px wide, 25 years ('01–'25) below the plot; \`itemwidth: ${itemwidth}\`, \`itemtextgap: 4\`, so each entry is its symbol, 4px, and its text${
      rows ? `. Centered on the figure (\`xref\` / \`yref: 'container'\`), so rows can use its full width; ${rows === 'fill' ? 'each row spread across it' : 'rows evenly filled'}` : ''
    }`,
    svgOnly: true,
    width: 412,
    props: {
      data: Array.from({ length: 25 }, (_, i) => ({
        type: kind === 'lines' ? 'scatter' as const : 'bar' as const,
        ...kind === 'lines' && { mode: 'lines' as const },
        name: `'${String(i + 1).padStart(2, '0')}`,
        x: [1, 2, 3],
        y: [i, i + 3, i + 1],
      })),
      layout: {
        ...baseLayout,
        height: 420,
        ...kind === 'bars' && { barmode: 'stack' },
        // (a container-referenced legend reserves the bottom as if the requested margin were free: the x axis's
        // labels need their own push, as in plotly)
        ...rows && { xaxis: { automargin: true } },
        legend: {
          orientation: 'h',
          itemwidth,
          itemtextgap: 4,
          ...rows && { rows, xref: 'container', yref: 'container', x: 0.5, xanchor: 'center', y: 0, yanchor: 'bottom' },
        },
      },
    },
  })),
  ...(['pct', 'count'] as const).map(view => ({
    id: `hhvs-${view}`,
    title: `household-vehicles Explorer, view \`${view}\``,
    note: `Explorer's \`<Plot>\` props: 5 stacked buckets over 30 category bars, centered legend below, −45° labels + automargin (${HHVS_WIDTH}px wide)`,
    props: hhvsProps(view),
    width: HHVS_WIDTH,
  })),
  onError(),
  ...onErrorDefault(),
]

/** `onError`: props the SVG backend can't draw, then can, in turn (plotly draws all four). */
function onError(): InteractFixture {
  const line = { type: 'scatter' as const, mode: 'lines+markers' as const, name: 'A', x: [1, 2, 3], y: [2, 1, 3] }
  const props: InteractFixture['props'] = { data: [{ ...line, error_y: { type: 'data' as const, array: [0.5, 0.5, 0.5] } }], layout: baseLayout }
  const fixed = { ...props, data: [line] }
  const steps = [props, fixed, { ...fixed, onDoubleClick: () => {} }, fixed]
  return {
    id: 'on-error',
    title: "`onError`: what the SVG backend can't draw (SVG only)",
    note: "`error_y` (which `<SvgPlot>` rejects), then drawable data, then an unsupported prop (which `<SvgBackend>` rejects), then drawable again, in turn (\"next\"). Each failure goes to `onError`, once, and a box the plot's size says so; the app re-renders on each (its log), with `data` written inline",
    svgOnly: true,
    inlineData: true,
    props,
    next: (_, n) => steps[n % steps.length],
  }
}

/** `onError`'s default (none passed), `errorFallback`, and `onError={false}`. */
function onErrorDefault(): InteractFixture[] {
  const line = { type: 'scatter' as const, mode: 'lines+markers' as const, name: 'A', x: [1, 2, 3], y: [2, 1, 3] }
  const props: InteractFixture['props'] = { data: [{ ...line, error_y: { type: 'data' as const, array: [0.5, 0.5, 0.5] } }], layout: baseLayout }
  const fixed = { ...props, data: [line] }
  const steps = [props, fixed, { ...props, errorFallback: 'No chart here' }, { ...props, errorFallback: (e: Error) => `No chart: ${e.message}` }]
  return [
    {
      id: 'on-error-default',
      title: "No `onError`: what the SVG backend can't draw (SVG only)",
      note: "`error_y`, then drawable data, then `error_y` with an `errorFallback` (content, then a function of the error), in turn (\"next\"): a box the plot's size says it couldn't be drawn (or shows `errorFallback`), React logs the error, and the rest of the page stays up",
      svgOnly: true,
      ownOnError: true,
      props,
      next: (_, n) => steps[n % steps.length],
    },
    {
      id: 'on-error-throw',
      title: "`onError={false}`: the error throws, to the app's boundary (SVG only)",
      note: "`error_y`: the app's error boundary (around each panel's plot) catches it",
      svgOnly: true,
      ownOnError: true,
      props: { ...props, onError: false },
    },
  ]
}

/** crashes' Fatalities by Month: a bar per year, grouped by month, labeled by `barLabels`' coverage. */
function byMonth(n: number, coverage: LabelCoverage, minSize?: number): InteractFixture {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const years = Array.from({ length: n }, (_, k) => 2026 - n + k)
  const series = years.map((year, k) => ({
    name: `'${String(year).slice(2)}`,
    values: months.map((_, i) => Math.round(42 + 10 * Math.sin((i - 3) * Math.PI / 6) + ((year * 7 + i * 11) % 17) + (k === n - 1 && i === 6 ? 15 : 0))),
  }))
  const labels = barLabels(series, coverage, { minSize })
  // each month's mean, as crashes draws it: a white line over a dark underlay
  const groupmeans = { line: { color: 'rgba(255,255,255,0.9)', opacity: 1 }, underlay: { color: 'rgba(0,0,0,0.5)', width: 4, opacity: 1 } }
  return {
    id: `by-month-${coverage}`,
    title: `\`barLabels(…, '${coverage}')\`: ${n} years by month (SVG only)`,
    note: coverage === 'highs'
      ? "over each month's highest bar, its count and year (ties: the later year); the top margin grows by `room` for the two lines. The month's mean line passes under the labels (`bartextlayer: 'above'`)"
      : `every bar's count, turned; where two overlap, the earlier year's shrinks (to ${minSize}px, \`bartextminsize\`), then gives way (\`bartextpriority\`), and all draw over the month's mean line (\`bartextlayer: 'above'\`). plotly draws them all, under the lines`,
    svgOnly: true,
    props: {
      data: series.map(({ name, values }, k) => ({ type: 'bar', name, x: months, y: values, marker: { color: `hsl(212, 70%, ${72 - 47 * k / Math.max(n - 1, 1)}%)` }, ...labels.traces[k] })),
      layout: { ...baseLayout, barmode: 'group', showlegend: false, margin: { l: 34, r: 6, t: 10 + labels.room, b: 26 }, groupmeans, ...labels.layout },
    },
  }
}

/** crashes' Car Crash Deaths on a phone: 26 stacked bars, inside labels, a total above each (an annotation). With
 *  `bartextpriority`, the inside labels the totals cover give way too. */
function crowdedBars(bartextpriority?: number): InteractFixture {
  const years = Array.from({ length: 26 }, (_, i) => 2001 + i)
  const wave = (k: number, amp: number, base: number) => years.map((y, i) => Math.round(base + amp * Math.sin(i * 0.7 + k) - (y === 2020 ? base * 0.25 : 0) + ((i * 37 + k * 11) % 23)))
  const kinds: [string, number[]][] = [['Drivers', wave(0, 40, 330)], ['Passengers', wave(1, 25, 120)], ['Pedestrians', wave(2, 20, 150)], ['Cyclists', wave(3, 4, 14)]]
  const totals = years.map((_, i) => kinds.reduce((s, [, ys]) => s + ys[i], 0))
  const priority = interestPriority(totals)
  return {
    ...bartextpriority === undefined ? {
      id: 'crowded-bars',
      title: "Crowded labels on a phone: `annotationoverlap`, `bartextpad`, `uniformtext` (SVG only)",
      note: "totals that would overlap give way, keeping the latest year, the max and min, then peaks and troughs (`interestPriority`); inside labels fill the thin bars (`bartextpad: 'scaled'`), too-short segments drop (`uniformtext` hide, 7px). plotly ignores the first two",
    } : {
      id: 'crowded-bars-labels',
      title: `The same, with \`bartextpriority: ${bartextpriority}\` (SVG only)`,
      note: 'the inside labels a total covers give way to it (totals rank 0 and up), so none overlap',
    },
    width: 360,
    svgOnly: true,
    props: {
      data: kinds.map(([name, y]) => ({ type: 'bar', name, x: years, y, texttemplate: '%{y}', textposition: 'inside' })),
      layout: {
        ...baseLayout,
        barmode: 'stack',
        showlegend: false,
        margin: { l: 30, r: 5, t: 20, b: 30 },
        uniformtext: { mode: 'hide', minsize: 7 },
        bartextpad: 'scaled',
        annotationoverlap: 'hide',
        ...bartextpriority !== undefined && { bartextpriority },
        annotations: years.map((x, i) => ({ x, y: totals[i], text: `${totals[i]}`, showarrow: false, yanchor: 'bottom', font: { size: 11 }, priority: priority[i] })),
      },
    },
  }
}


/** crashes' NJ DOT crashes, stacked by severity or by county, labeled inside, labels too small to read hidden
 *  (`uniformtext` hide, 7px). `scope: 'trace'` sizes each series' labels alike, apart from the other series'. */
function uniformScope(by: 'severity' | 'county', scope: 'plot' | 'trace'): InteractFixture {
  const series = by === 'severity' ? SEVERITY : COUNTIES
  return {
    id: `uniform-${by}-${scope}`,
    title: `Stacked by ${by}, \`uniformtext\`${scope === 'plot' ? '' : ` \`scope: '${scope}'\``} (SVG only)`,
    note: by === 'county'
      ? "21 series: each county's labels at one size, those under 7px hidden. Without a scope, every county's would shrink to the tightest; with `mode: false`, dozens would show at 0–6px"
      : scope === 'plot'
        ? "plotly's: every label at the size of the one that shrinks most, so Injury's short labels (\"82k\") shrink to Other's long ones (\"230k\")"
        : "each series' labels at one size: Injury's, short, larger than Other's. plotly ignores `scope`, sizing them all alike",
    svgOnly: true,
    props: {
      data: series.map(([name, y]) => ({ type: 'bar', name, x: UNIFORM_YEARS, y, text: y.map(thousands), textposition: 'inside', textangle: 0 })),
      layout: {
        ...baseLayout,
        barmode: 'stack',
        showlegend: by === 'severity',
        uniformtext: { mode: 'hide', minsize: 7, ...scope !== 'plot' && { scope } },
      },
    },
  }
}

/** `layout.stacktotals` (`specs/done/stack-totals.md`), on a town's deaths by victim type: each year's total over its
 *  stack, and no label inside a year's only segment. Pinning a type (`soloMode: 'hide'`) leaves its bars, each its
 *  year's only one: totals of it alone, and no labels. */
function stackTotals(): InteractFixture {
  return {
    id: 'stack-totals',
    title: '`layout.stacktotals` (SVG only)',
    note: "each year's total over its stack; a year with one victim type keeps no label inside, as its total says the same. Pinning a type (`soloMode: 'hide'`) sums it alone, with no app code",
    svgOnly: true,
    props: {
      data: TOWN_DEATHS.map(([name, y]) => ({ type: 'bar', name, x: TOWN_YEARS, y, texttemplate: '%{y}', textposition: 'inside', textangle: 0 })),
      layout: { ...baseLayout, barmode: 'stack', stacktotals: {} },
      soloMode: 'hide',
    },
  }
}

/** `datatable` (`specs/data-table.md`), on crashes' NJ crashes by severity: a "Table" toggle and a "CSV" download under
 *  the chart. Its table: a row per year, a column per legend item (a part a type stacks on top for 2025's projection,
 *  `showlegend: false` and of another name, stays out), the fatal rate (on y2, its header with the axis' `%`) and a
 *  Total over the stacked bars. "next" switches the CSV between raw and rounded (`csv: 'rounded'`). */
function datatable(): InteractFixture {
  const rate = UNIFORM_YEARS.map((_, i) => SEVERITY[0][1][i] / SEVERITY.reduce((sum, [, y]) => sum + y[i], 0) * 100)
  return {
    id: 'datatable',
    title: '`datatable`: the numbers plotted, as a table and a CSV',
    note: 'a Table toggle and a CSV download, with no per-chart code: a row per year, a column per legend item, a Total over the stack',
    props: {
      data: [
        ...SEVERITY.map(([name, y]) => ({ type: 'bar' as const, name, legendgroup: name, x: UNIFORM_YEARS, y, hovertemplate: `%{y:,}<extra>${name}</extra>` })),
        { type: 'bar', name: 'Fatal (projected)', legendgroup: 'Fatal', showlegend: false, x: [2025], y: [140], marker: { color: '#c3c7fd' } },
        { type: 'scatter', mode: 'lines', name: 'Fatal rate', x: UNIFORM_YEARS, y: rate, yaxis: 'y2', hovertemplate: '%{y:.3f}%<extra>Fatal rate</extra>' },
      ],
      layout: { ...baseLayout, barmode: 'stack', yaxis2: { overlaying: 'y', side: 'right', ticksuffix: '%', rangemode: 'tozero', showgrid: false, automargin: true } },
      datatable: { name: 'NJ crashes, by severity' },
    },
    // the CSV rounded as the table shows it, then raw again
    next: (props, n) => ({ ...props, datatable: { name: 'NJ crashes, by severity', csv: n % 2 ? 'rounded' : 'raw' } }),
  }
}

/** `datatable.open` / `onOpenChange`: the app keeps whether the table shows */
function datatableOpen(): InteractFixture {
  const { props } = datatable()
  return {
    id: 'datatable-open',
    title: "`datatable.open` / `onOpenChange`: the app keeps whether the table shows",
    note: "the app's own button shows it too; the toggle asks the app",
    props,
    tableOpen: true,
  }
}

/** `hover: 'dock'` (`specs/hover-defaults-and-dock.md`), on the same chart: the numbers at the hovered x in a panel
 *  under it, a click pins (×, Escape, or a click outside unpins); `'auto'`: the box with a mouse, the dock on a phone;
 *  a scrub (SVG's `touch: 'scrub'`) moves the pin. */
function dock(): InteractFixture[] {
  const { props } = datatable()
  const base = { ...props, datatable: undefined }
  return [
    {
      id: 'dock',
      title: "`hover: 'dock'`: the numbers under the chart, not over it",
      note: 'hover for the numbers at a year, click to pin them (× or Escape unpins); the box stays away from the bars',
      props: { ...base, hover: 'dock' },
    },
    {
      id: 'dock-pinned',
      title: "`pinnedX` / `onPinnedXChange`: the app keeps the dock's pin",
      note: 'this app pins even years only: a click on 2015 pins 2014. Its button pins 2020',
      props: { ...base, hover: 'dock' },
      pinX: { snap: x => typeof x === 'number' && x % 2 ? x - 1 : x, button: 2020 },
    },
    {
      id: 'dock-auto',
      title: "`hover: 'auto'`: the box with a mouse, the dock on a phone",
      note: 'the box here; on a touch device, a tap pins the year in a dock under the chart',
      props: { ...base, hover: 'auto' },
    },
    {
      id: 'dock-float',
      title: "`hover: 'float'`: the numbers in a panel over the chart, away from the pointer",
      note: "hover in the lower half: the panel's at the top; in the upper half, at the bottom. Click to pin (× or Escape unpins). On a chart taller than the screen it sticks to the screen's edge",
      props: { ...base, hover: 'float' },
    },
    {
      id: 'dock-scrub',
      title: "`hover: 'dock'` with `config.touch: 'scrub'` (SVG only)",
      note: 'on a touch device, drag a finger sideways: the dock follows it, and stays where it lifts',
      svgOnly: true,
      props: { ...base, hover: 'dock', config: { touch: 'scrub' } as PlotProps['config'] },
    },
  ]
}

/** `<Plot>`'s hover defaults (`specs/hover-defaults-and-dock.md`): no `hovermode`, a unified box (on the page's
 *  background); per-point boxes on the page's colors, each with its trace's color as its border; `hoverlabel.bgcolor:
 *  'trace'`, plotly's boxes in their trace's color, with text that reads on them (black on crashes' orange, not
 *  plotly's #444). */
function hoverDefaults(): InteractFixture[] {
  const { props } = datatable()
  const lines = ['#e76624', '#17becf', '#bcbd22'].map((color, i) => ({
    type: 'scatter' as const, mode: 'lines' as const, name: ['Crashes', 'Injuries', 'Deaths'][i], x: UNIFORM_YEARS,
    y: UNIFORM_YEARS.map((_, j) => 100 * (i + 1) + ((j * (37 + 11 * i)) % 50)), line: { color },
  }))
  const layout = { ...baseLayout, hovermode: undefined }
  return [
    {
      id: 'hover-default',
      title: 'no `hovermode`: a unified box, on the page\'s background',
      note: "plotly's default is `closest`; `<Plot>`'s, for bars and lines, `x unified`",
      props: { ...props, datatable: undefined, layout: { ...props.layout, hovermode: undefined } },
    },
    {
      id: 'hover-point',
      title: "per-point boxes (`hovermode: 'x'`) on the page's colors, bordered in each trace's",
      note: "plotly draws them in the trace's color, under #444 or white text (2.9:1 on this orange)",
      props: { data: lines, layout: { ...layout, hovermode: 'x' } },
    },
    {
      id: 'hover-trace',
      title: "`hoverlabel.bgcolor: 'trace'`: boxes in their trace's color, with text that reads on them",
      note: "black on the orange and the cyan, where plotly's #444 falls short of 4.5:1",
      props: { data: lines, layout: { ...layout, hovermode: 'x', hoverlabel: { bgcolor: 'trace' } } },
    },
  ]
}

/** `legend.swatch` / `legend.label` (`specs/done/legend-targets.md`): each part of a legend item with its own click and
 *  hover; `onLegendItem` logs them. */
function legendTargetFixtures(): InteractFixture[] {
  const x = [1, 2, 3, 4, 5, 6]
  const DAYS = Array.from({ length: 30 }, (_, i) => i + 1)
  /** crashes' /days: a holiday's ticks share its `legendgroup`, the first with its item; `onLegendItem` hears it */
  const legendShapes = (id: string, title: string, note: string, label?: { click: false }): InteractFixture => ({
    id,
    title,
    note,
    legendEvents: true,
    props: {
      data: [{ type: 'scatter', mode: 'lines', name: 'Crashes', showlegend: false, x: DAYS, y: DAYS.map(d => 20 + ((d * 7) % 11)) }],
      layout: {
        ...baseLayout,
        legend: { ...baseLayout.legend, swatch: { click: 'toggle' }, ...label && { label }, showall: true },
        shapes: [
          ...[5, 12, 19].map((x, i) => ({
            type: 'line' as const, x0: x, x1: x, y0: 0, y1: 1, yref: 'paper' as const, line: { color: '#e6550d', width: 2 },
            legendgroup: 'easter', ...i === 0 && { name: 'Easter', showlegend: true },
          })),
          {
            type: 'rect' as const, x0: 22, x1: 24, y0: 0, y1: 1, yref: 'paper' as const, layer: 'below' as const,
            fillcolor: 'rgba(148,103,189,0.3)', line: { width: 0 }, name: 'Thanksgiving', showlegend: true,
          },
        ],
      },
      config,
    },
  })
  // crashes' /days: a row per year, a column per day of the year; each moving day marked on each row, and its legend
  // item over its median column (`legendx`); "next" lines the rows up on Thanksgiving, which moves them
  const YEARS = Array.from({ length: 10 }, (_, i) => 2015 + i)
  const doy = (y: number, m: number, d: number) => (Date.UTC(y, m, d) - Date.UTC(y, 0, 1)) / 864e5
  /** The `n`th (from 1; -1: last) weekday `wd` (0: Sunday) of month `m` */
  const nth = (y: number, m: number, wd: number, n: number) => {
    if (n < 0) {
      const last = new Date(Date.UTC(y, m + 1, 0))
      return doy(y, m, last.getUTCDate() - (last.getUTCDay() - wd + 7) % 7)
    }
    return doy(y, m, 1 + (wd - new Date(Date.UTC(y, m, 1)).getUTCDay() + 7) % 7 + 7 * (n - 1))
  }
  const MOVING: { key: string, name: string, color: string, day: (y: number) => number }[] = [
    { key: 'dst-start', name: 'DST starts', color: '#00b894', day: y => nth(y, 2, 0, 2) },
    { key: 'memorial', name: 'Memorial Day', color: '#e24d8b', day: y => nth(y, 4, 1, -1) },
    { key: 'labor', name: 'Labor Day', color: '#008a17', day: y => nth(y, 8, 1, 1) },
    { key: 'halloween', name: 'Halloween', color: '#d28e05', day: y => doy(y, 9, 31) },
    { key: 'dst-end', name: 'DST ends', color: '#f47230', day: y => nth(y, 10, 0, 1) },
    { key: 'thanksgiving', name: 'Thanksgiving', color: '#6a4ce2', day: y => nth(y, 10, 4, 4) },
  ]
  const median = (vs: number[]) => [...vs].sort((a, b) => a - b)[vs.length >> 1]
  // (`nudge`: some days' marks moved, by columns)
  const daysFigure = (shift: (y: number) => number, nudge: Record<string, number> = {}): InteractFixture['props'] => ({
    data: [{
      type: 'heatmap', x: Array.from({ length: 366 }, (_, i) => i), y: YEARS, ygap: 1, colorscale: 'Blues', hoverongaps: false,
      z: YEARS.map(y => Array.from({ length: 366 }, (_, c) => {
        const d = c - shift(y)
        return d < 0 || d >= 365 ? null : 300 + 120 * Math.sin(d / 58) + ((d * 37 + y * 11) % 90) + (d % 7 === 5 ? 160 : 0)
      })),
      colorbar: { thickness: 10, len: 0.9, outlinewidth: 0 },
    }],
    layout: {
      ...baseLayout,
      height: 330,
      margin: { t: 20, r: 10, b: 30, l: 44 },
      hovermode: 'closest',
      showlegend: true,
      legend: { placement: 'x', swatch: { click: 'toggle' }, label: { click: false }, showall: true, font: { size: 12 } },
      xaxis: { range: [-0.5, 365.5], showgrid: false, zeroline: false, tickmode: 'array', tickvals: [15, 105, 196, 288], ticktext: ['Jan', 'Apr', 'Jul', 'Oct'] },
      yaxis: { range: [2014.5, 2024.5], dtick: 2, showgrid: false, zeroline: false },
      shapes: MOVING.flatMap(md => YEARS.map((y, i) => ({
        type: 'line' as const, xref: 'x' as const, yref: 'y' as const, x0: md.day(y) + shift(y) + (nudge[md.key] ?? 0), x1: md.day(y) + shift(y) + (nudge[md.key] ?? 0), y0: y + 0.5, y1: y + 0.25,
        line: { color: md.color, width: 2 }, legendgroup: md.key,
        ...i === 0 && { name: md.name, showlegend: true, legendx: median(YEARS.map(yy => md.day(yy) + shift(yy))) + (nudge[md.key] ?? 0) },
      }))),
    },
    config,
    legendTip: (item, target) => target === 'swatch' ? item.hidden ? `Mark ${item.trace} on each row` : `Hide ${item.trace}'s marks` : null,
  })
  const thanksgiving = MOVING.find(m => m.key === 'thanksgiving')!
  // (pltly's `legend.poles`, which plotly's `Legend` type doesn't have)
  const BENT = { poles: 'bent' as const }
  /** The days lined up on Thanksgiving, with a dotted line down their column and a marker on it, neither with a legend
   *  item (as /days' controls add and remove shapes: the strip's held height mustn't start afresh) */
  const linedUp = (): InteractFixture['props'] => {
    const p = daysFigure(y => 330 - thanksgiving.day(y))
    return {
      ...p,
      data: [...p.data, { type: 'scatter', mode: 'markers', x: [330], y: [2024.4], showlegend: false, hoverinfo: 'skip', marker: { size: 6, color: '#888' } }],
      layout: { ...p.layout, shapes: [...p.layout?.shapes ?? [], { type: 'line', xref: 'x', yref: 'paper', x0: 330, x1: 330, y0: 0, y1: 1, line: { color: '#888', width: 1, dash: 'dot' } }] },
    }
  }
  const bentDays = (p: InteractFixture['props'], minlanes?: number): InteractFixture['props'] => ({ ...p, layout: { ...p.layout, legend: { ...p.layout?.legend, ...BENT, ...minlanes !== undefined && { minlanes } } } })
  // (Halloween's marks 4 columns earlier, DST ends' 4 later: afresh, Labor Day and Halloween would swap tiers)
  const NUDGE = { halloween: -4, 'dst-end': 4 }
  const lines = ['Crashes', 'Injuries', 'Deaths'].map((name, i) => ({
    type: 'scatter' as const, mode: 'lines' as const, name, x, y: x.map(v => 10 * (i + 1) + ((v * (7 + 3 * i)) % 9)),
  }))
  // awair's: a device's metrics share its `legendgroup`
  const devices = ['Office', 'Bedroom'].flatMap((device, d) => ['PM2.5', 'CO₂'].map((metric, m) => ({
    type: 'scatter' as const, mode: 'lines' as const, name: `${device} ${metric}`, legendgroup: device, x,
    y: x.map(v => 10 + 20 * m + 5 * d + ((v * (3 + d + m)) % 7)),
    line: { color: ['#1f77b4', '#ff7f0e'][d], dash: m ? 'dot' as const : 'solid' as const },
  })))
  return [
    {
      id: 'legend-toggle',
      title: "`legend.swatch.click: 'toggle'`, `showall`: the swatch hides or shows its line, the label pins it",
      note: 'a hidden line\'s swatch is hollow; "Hide all" / "Show all" last; the log shows each part\'s events',
      legendEvents: true,
      props: { data: lines, layout: { ...baseLayout, legend: { swatch: { click: 'toggle' }, showall: true } }, config },
    },
    {
      id: 'legend-toggle-all',
      title: "`legend.itemclick: 'toggle'`: plotly's default, both parts toggle",
      note: 'one hit region per item (the parts act the same)',
      props: { data: lines, layout: { ...baseLayout, legend: { itemclick: 'toggle' } }, config },
    },
    {
      id: 'legend-tips',
      title: '`legend.swatch.tip` / `legend.label.tip`: a tooltip over each part (`%{name}`: the item\'s name)',
      note: "the parts act alike (both pin), so only their tips split them; keyboard focus shows the label's (SVG), and each item's `aria-description` has both",
      props: { data: lines, layout: { ...baseLayout, legend: { swatch: { tip: "%{name}'s line" }, label: { tip: 'Click to pin %{name}' } } }, config },
    },
    {
      id: 'legend-tips-fn-alike',
      title: "`legendTip` where the parts act alike (`itemclick: 'toggle'`): it splits them",
      note: "the swatch's tip and the label's differ, so each part has its own region, though both toggle",
      props: {
        data: lines,
        layout: { ...baseLayout, legend: { itemclick: 'toggle' } },
        config,
        legendTip: (item, target) => `${target === 'swatch' ? 'The swatch' : 'The label'}: ${item.hidden ? 'show' : 'hide'} ${item.trace}`,
      },
    },
    {
      id: 'legend-at-x',
      title: "Legend items over their x (`legend.placement: 'x'`, `legendx`): crashes' /days",
      note: "each moving day's item stands over its median column, a line down to the rows; where they'd overlap they stack (Halloween, DST ends, Thanksgiving), and no line crosses an item. \"Hide all\" (no x) goes at the left. The swatch shows or hides a day's marks; \"next\" lines the rows up on Thanksgiving, and the items follow; again, by date with Halloween's and DST ends' marks 4 columns further apart, the items keep their tiers (a fresh layout, `&n=2`, would swap Labor Day's and Halloween's)",
      svgOnly: true,
      width: 760,
      legendEvents: true,
      colorbarEvents: true,
      props: daysFigure(() => 0),
      next: (_, n) => [daysFigure(() => 0), daysFigure(y => 330 - thanksgiving.day(y)), daysFigure(() => 0, NUDGE)][n % 3],
    },
    {
      id: 'legend-at-x-bent',
      title: "`legend.poles: 'bent'`: the strip in fewer rows, each pole bent across to its day",
      note: "each item as near over its day as it goes; one that isn't drops (through a gap in the rows below) to a band over the plot, runs across it in a lane to its day, then down. No run crosses another pole. Narrow the window (or open it on a phone) to see the rows fill; \"next\" lines the rows up on Thanksgiving",
      svgOnly: true,
      width: 760,
      legendEvents: true,
      props: bentDays(daysFigure(() => 0)),
      next: (_, n) => bentDays(n % 2 ? linedUp() : daysFigure(() => 0)),
    },
    {
      id: 'legend-at-x-bent-lanes',
      title: "`legend.minlanes`: the band reserves lanes, so the plot doesn't move as the days do",
      note: "bent poles' band holds at least one lane, even where no pole bends: lined up on Thanksgiving (\"next\"), a phone's strip needs one more lane than unaligned, and the plot stays put. Without it (above), the strip grows a lane the first time, and keeps it",
      svgOnly: true,
      width: 760,
      legendEvents: true,
      props: bentDays(daysFigure(() => 0), 1),
      next: (_, n) => bentDays(n % 2 ? linedUp() : daysFigure(() => 0), 1),
    },
    {
      id: 'legend-buttons',
      title: "Buttons on each legend item (`legendButtons`): an eye, and the app's \"line up\" (crashes' /days)",
      note: "the eye shows or hides a day's marks (struck through while they're hidden); the align button is the page's, pressed while the rows line up on its day, and the label does the same. Each has its own tip, tint and `aria-pressed`; Tab here, then the arrows step through the buttons. \"next\": the buttons on an ordinary legend",
      svgOnly: true,
      width: 760,
      legendEvents: true,
      legendButtons: true,
      props: daysFigure(() => 0),
      next: (_, n) => n % 2 ? { data: lines, layout: { ...baseLayout, legend: { showall: true } }, config } : daysFigure(() => 0),
    },
    ...(() => {
      const days = daysFigure(() => 0)
      const [heat] = days.data
      const z = (heat as { z: (number | null)[][] }).z
      const date = (y: number, c: number) => new Date(Date.UTC(y, 0, 1 + c)).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
      const cells = {
        id: 'heatmap-cells',
        title: "A heatmap's cells: outlined, pinned, stepped with the keys; on a phone, docked (crashes' /days)",
        note: "hover a cell (outlined), click to pin it, then hover others (fainter); Tab here, then arrows step, Enter pins, Escape clears. The mouse box-zooms x (y is fixed). On a phone (`hover: 'auto'`): a tap pins a cell in the dock under the chart, one finger scrubs another to compare, two pinch x, and a double tap resets",
        svgOnly: true,
        width: 760,
        props: {
          ...days,
          data: [{ ...heat, hovertext: z.map((row, i) => row.map((v, c) => v === null ? '' : date(YEARS[i], c))) } as unknown as PlotProps['data'][number]],
          hover: 'auto',
          layout: { ...days.layout, dragmode: 'zoom', yaxis: { ...days.layout!.yaxis, fixedrange: true } },
          config: { ...days.config, touch: 'scrub', doubleClick: 'reset' } as PlotProps['config'],
        },
      } satisfies InteractFixture
      // (no `hovercross`: nothing to pick from the y labels, so the loupe alone keeps the page from scrolling under it)
      return [cells, {
        ...cells,
        id: 'heatmap-scrub-loupe',
        title: "A finger held still shows the loupe, each axis magnified its own (`touch: 'scrub'`, `loupe: { zoom: { x: 8, y: 1.5 } }`; crashes' /days)",
        note: "on a phone: one finger dragged sideways scrubs the cells at once, with no loupe; held still for 350ms first, the cells under it show magnified above it (the days 8× across, the years 1.5× down), as it then drags any way (the page doesn't scroll), until it lifts",
        props: { ...cells.props, config: { ...cells.props.config, loupe: { zoom: { x: 8, y: 1.5 } } } as PlotProps['config'] },
      } satisfies InteractFixture, {
        ...cells,
        id: 'heatmap-scrub-loupe-cross',
        title: "The loupe over a heatmap's cross: the cells as they are (`hovercross` as /days': the rest faded, the row and column brightened and widened 8px)",
        note: "on a phone: a finger held still shows the loupe, the days 8× across; the hovered day's row and column stand out on the chart, but not in the loupe, where the days around it show at their own widths and colors, the hovered one outlined",
        props: {
          ...cells.props,
          data: [{ ...cells.props.data[0], hovercross: { show: 'row+column', fade: 0.6, brighten: 0.15, widen: 8 } } as unknown as PlotProps['data'][number]],
          config: { ...cells.props.config, loupe: { zoom: { x: 8, y: 1.5 } } } as PlotProps['config'],
        },
      } satisfies InteractFixture]
    })(),
    (() => {
      const DAYS = 12
      const years = [2021, 2022, 2023]
      // view n: each row's days n columns right (wrapping), as /days lines its rows up on a holiday
      const day = (c: number, n: number) => ((c - n) % DAYS + DAYS) % DAYS
      const view = (n: number): InteractFixture['props'] => ({
        data: [{
          type: 'heatmap', x: Array.from({ length: DAYS }, (_, c) => c), y: years,
          // (colored by day, so a shift shows)
          z: years.map((_, r) => Array.from({ length: DAYS }, (_, c) => day(c, n) + r / 3)),
          hovertext: years.map(y => Array.from({ length: DAYS }, (_, c) => `${y} day ${day(c, n)}`)),
          hoverinfo: 'text', showscale: false,
        } as unknown as PlotProps['data'][number], {
          // (each column's day, on a line under the cells)
          type: 'scatter', mode: 'lines+markers', xaxis: 'x', yaxis: 'y2', showlegend: false,
          x: Array.from({ length: DAYS }, (_, c) => c), y: Array.from({ length: DAYS }, (_, c) => day(c, n)),
          hovertext: Array.from({ length: DAYS }, (_, c) => `day ${day(c, n)}`), hoverinfo: 'text',
        } as unknown as PlotProps['data'][number]],
        hover: 'auto',
        layout: {
          margin: { t: 10, r: 10, b: 30, l: 50 }, height: 280, xaxis: { fixedrange: true },
          yaxis: { fixedrange: true, dtick: 1, domain: [0.35, 1] }, yaxis2: { fixedrange: true, domain: [0, 0.28], range: [-1, 12] },
        },
        config: { touch: 'scrub' } as PlotProps['config'],
      })
      return {
        id: 'heatmap-pin-kept',
        title: 'The app keeps the pinned cell (`pinnedCell` / `onPinnedCellChange`): through a re-layout, the same day',
        note: "click (on a phone, tap) a cell: the app pins it. \"next\" shifts each row's days a column right, and the app moves its pin with its day, so the same day stays pinned (docked on a phone, the readout too). Click it again, Escape, the dock's ×, or a click outside unpins. On a phone, a tap on the line under the cells pins its point (the app's too), which moves with its day the same way; \"pin the line's 3rd point\" has the app pin one itself (with a mouse, only the app does)",
        svgOnly: true,
        width: 520,
        props: view(0),
        next: (_, n) => view(n),
        pin: { shift: ({ trace, cell: [r, c] }) => ({ trace, cell: [r, (c + 1) % DAYS] }), shiftPoint: ({ trace, index }) => ({ trace, index: (index + 1) % DAYS }) },
      } satisfies InteractFixture
    })(),
    (() => {
      const COLS = 24
      const years = [2015, 2016, 2017, 2018, 2019, 2020]
      const xs = Array.from({ length: COLS }, (_, c) => c)
      return {
        id: 'heatmap-picks',
        title: "Pick out a heatmap's rows (from the years) and columns (from the line under it); the app keeps them (`picks` / `onPicksChange`)",
        note: "with a mouse: hover a year (labeled or not) and its row shows; click to pick it (again lets it go), Cmd / Ctrl-click adds or takes out one, Shift-click picks the run from the last, and a drag along the years picks the run. The same along the line under the cells for columns (a drag there picks, not zooms; a box on the cells still zooms x). A hovered cell's cross shows over the picks. On a phone: tap a year to add or take it out, long press then drag along the years or the line to add a run; a swipe on the years scrolls. Escape, or a tap off the chart, lets them go",
        svgOnly: true,
        width: 520,
        picks: true,
        props: {
          data: [
            {
              type: 'heatmap', x: xs, y: years, z: years.map((_, r) => xs.map(c => r * COLS + c)), showscale: false,
              hovertext: years.map(y => xs.map(c => `${y} day ${c}`)), hoverinfo: 'text',
              hovercross: { show: 'row+column', brighten: true, widen: true, outline: true },
            },
            {
              type: 'scatter', mode: 'lines', x: xs, y: xs.map(c => 60 + c), xaxis: 'x', yaxis: 'y2', showlegend: false,
              hovertext: xs.map(c => `day ${c}`), hoverinfo: 'text', line: { color: '#4285f4', width: 2 },
            },
          ] as unknown as PlotProps['data'],
          hover: 'auto',
          layout: {
            margin: { t: 10, r: 10, b: 30, l: 60 }, height: 300, showlegend: false, dragmode: 'zoom', hovermode: 'closest',
            yaxis: { fixedrange: true, dtick: 2, domain: [0.35, 1] }, yaxis2: { fixedrange: true, domain: [0, 0.28], range: [55, 88] },
          },
          config: { touch: 'scrub', scrub: 'any', doubleClick: 'reset' } as PlotProps['config'],
        },
      } satisfies InteractFixture
    })(),
    ...(() => {
      const days = daysFigure(() => 0)
      const [heat] = days.data
      const z = (heat as { z: (number | null)[][] }).z
      // (each day's mean over the years, in a panel under the heatmap, ±40 around it: crashes' /days)
      const mean = Array.from({ length: 366 }, (_, c) => {
        const vs = z.map(row => row[c]).filter((v): v is number => v !== null)
        return vs.length ? vs.reduce((a, b) => a + b, 0) / vs.length : null
      })
      const day = (c: number) => new Date(Date.UTC(2023, 0, 1 + c)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
      const xs = mean.map((_, c) => c)
      const band = (d: number) => mean.map(v => v === null ? null : v + d)
      const panel = { xaxis: 'x', yaxis: 'y2', showlegend: false } as const
      const dockLine = {
        id: 'heatmap-dock-line',
        title: "A heatmap and a line under it, docked on a phone: a tap on either shows it (crashes' /days)",
        note: "on a phone (`hover: 'auto'`): a tap on a cell pins it in the dock, a tap on the line under the heatmap pins its point (its `hovertext`) in its place, marked on the line, and a scrub along the line moves that pin. With a mouse, a hovered point on the line is marked. The band's edges (`hoverinfo: 'skip'`) aren't hovered. A hovered cell's row and column show past the veil over the rest (`hovercross`), while the mouse is over it or a finger scrubs, and the column carries down the line's panel; a point on the line picks the column at it",
        svgOnly: true,
        width: 760,
        props: {
          ...days,
          data: [
            { ...heat, hovercross: 'row+column' },
            { type: 'scatter', mode: 'lines', x: xs, y: band(-40), hoverinfo: 'skip', line: { width: 0 }, ...panel },
            { type: 'scatter', mode: 'lines', x: xs, y: band(40), hoverinfo: 'skip', line: { width: 0 }, fill: 'tonexty', fillcolor: 'rgba(66,133,244,0.2)', ...panel },
            { type: 'scatter', mode: 'lines', name: 'Average', x: xs, y: mean, hovertext: mean.map((v, c) => v === null ? '' : `${day(c)}: ${v.toFixed(1)} on average`), hovertemplate: '%{hovertext}<extra></extra>', line: { color: '#4285f4', width: 2 }, ...panel },
          ] as PlotProps['data'],
          hover: 'auto',
          layout: {
            ...days.layout,
            height: 440,
            xaxis: { ...days.layout!.xaxis, anchor: 'y2' },
            yaxis: { ...days.layout!.yaxis, domain: [0.32, 1], fixedrange: true },
            yaxis2: { domain: [0, 0.24], anchor: 'x', range: [150, 700], fixedrange: true, showgrid: false, zeroline: false },
          },
          config: { ...days.config, touch: 'scrub' } as PlotProps['config'],
        },
      } satisfies InteractFixture
      // (the page's `?show=&fade=&brighten=&widen=&outline=`, each style's strength: `0` (`fade`: `false`) turns it off)
      const q = new URLSearchParams(typeof location === 'undefined' ? '' : location.search)
      const num = (k: string, dflt: number) => q.has(k) ? Number(q.get(k)) : dflt
      const style: HoverCrossStyle = {
        show: (q.get('show') ?? 'row+column') as HoverCrossStyle['show'],
        fade: num('fade', 0.25) || false,
        brighten: num('brighten', 0.15),
        widen: num('widen', 5),
        outline: num('outline', 1),
      }
      const scrubAny = {
        ...dockLine,
        id: 'heatmap-scrub-any',
        title: "One finger scrubs the cells any way; the page scrolls from beside them (`scrub: 'any'`; crashes' /days)",
        note: "on a phone: one finger on the cells or the line moves the hover whichever way it goes (up a column, too), and the page doesn't scroll under it; a swipe from the years, the margins or the page beside the chart scrolls it. Two fingers pinch the days, and one on the days' labels pans them, as with `'sideways'`. A tap on a cell pins it; a tap on the chart's margins, tick labels or padding unpins it",
        props: { ...dockLine.props, config: { ...dockLine.props.config, scrub: 'any' } as PlotProps['config'] },
      } satisfies InteractFixture
      return [dockLine, scrubAny, {
        ...dockLine,
        id: 'heatmap-cross-styles',
        title: "A heatmap's cross, its styles mixed (`hovercross: { fade, brighten, widen, outline }`; crashes' /days)",
        note: `the heatmap-dock-line figure, \`hovercross: ${JSON.stringify(style)}\`: a hovered or pinned cell's row and column, the others faded, their cells lightened and drawn wider (taller) than they are, over their neighbors, with rails along them. Set each in the URL: \`?fixture=heatmap-cross-styles&backend=svg&fade=0.25&brighten=0.15&widen=5&outline=1&show=row+column\` (0: off)`,
        props: { ...dockLine.props, data: [{ ...dockLine.props.data[0], hovercross: style }, ...dockLine.props.data.slice(1)] as PlotProps['data'] },
      } satisfies InteractFixture]
    })(),
    (() => {
      const days = daysFigure(() => 0)
      return {
        id: 'heatmap-touch-pan',
        title: "A heatmap on a phone: `touch: 'pan'` and `loupe` (crashes' /days)",
        note: "on a touch device: one finger sideways pans the days (stopping at the year's ends), two zoom them, a tap pins a cell, and a long press, then a drag, moves the hover, with the cells under your finger magnified above it (`loupe`)",
        svgOnly: true,
        width: 760,
        props: {
          ...days,
          layout: { ...days.layout, xaxis: { ...days.layout!.xaxis, range: [100, 160], minallowed: -0.5, maxallowed: 365.5 }, yaxis: { ...days.layout!.yaxis, fixedrange: true } },
          config: { ...days.config, touch: 'pan', loupe: true } as PlotProps['config'],
        },
      } satisfies InteractFixture
    })(),
    ...(() => {
      // a million cells, made when one's drawn (not on every page of fixtures)
      const n = 1000
      let z: number[][] | undefined
      const cells = () => z ??= Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => Math.sin(c / 37) * Math.cos(r / 23) + ((c * 7 + r * 13) % 17) / 34))
      // (`uneven`: centers not evenly spaced, so each column and row is drawn on its own)
      const figure = (uneven: boolean): InteractFixture['props'] => {
        let data: PlotProps['data'] | undefined
        return {
          get data() {
            return data ??= [{ type: 'heatmap', z: cells(), ...uneven && { x: Array.from({ length: n }, (_, i) => i + (i % 3 === 0 ? 0.2 : 0)) }, colorscale: 'Viridis', showscale: false }] as PlotProps['data']
          },
          layout: { ...baseLayout, height: 360, margin: { t: 10, r: 10, b: 30, l: 40 }, dragmode: 'pan', hovermode: 'closest' },
          config: { touch: 'pan', loupe: true } as PlotProps['config'],
        }
      }
      const note = "on a touch device: one finger pans, two zoom, a long press, then a drag, moves the hover under the loupe; a frame draws the cells' bitmap (a pixel a cell) where they are now, so it costs the screen's pixels, not the cells"
      return [
        { id: 'heatmap-1m', title: 'A million cells (1000 × 1000), panned and zoomed on a phone', note, svgOnly: true, width: 760, props: figure(false) },
        { id: 'heatmap-1m-uneven', title: 'A million cells, unevenly spaced (each column and row drawn on its own)', note, svgOnly: true, width: 760, props: figure(true) },
      ] satisfies InteractFixture[]
    })(),
    (() => {
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
      const modes = ['near', 'above', 'below', false] as const
      // z: 0–59, a row at a time; `zmax` 50, so the last 9 are colored (and match) as 50
      const figure = (highlight: typeof modes[number], label?: true): InteractFixture['props'] => ({
        data: [{
          type: 'heatmap', x: months, y: [2020, 2021, 2022, 2023, 2024], ygap: 2, colorscale: 'Viridis', zmin: 0, zmax: 50,
          z: [0, 1, 2, 3, 4].map(r => months.map((_, c) => r * 12 + c)),
          colorbar: { title: { text: 'Count' }, ...{ highlight } as object },
        }],
        layout: { ...baseLayout, height: 300, margin: { t: 20, r: 10, b: 30, l: 50 }, hovermode: 'closest', yaxis: { dtick: 1 } },
        config,
        ...label && { colorbarLabel: (z: number) => `${Math.round(z)} crashes` },
      })
      return {
        id: 'colorbar-highlight',
        title: 'Colorbar highlight (`colorbar.highlight`): hover the bar to pick out cells by value',
        note: "hover (or drag along, or tab to and arrow) the colorbar: the cells near that value stay, the rest fade; values past `zmax` (50) match as 50. \"next\" cycles `'near'` → `'above'` → `'below'` → off, then again with `colorbarLabel`",
        svgOnly: true,
        width: 600,
        colorbarEvents: true,
        props: figure('near'),
        next: (_, n) => figure(modes[n % 4], n >= 4 || undefined),
      } satisfies InteractFixture
    })(),
    (() => {
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
      // a bar along the plot (`orientation: 'h'`): under it, on the figure (`yref: 'container'`, its margin reserved
      // under the x axis); over it (plotly's default place); short, at the left, with ratio ticks; crashes' /days
      const UNDER = { orientation: 'h', yref: 'container', y: 0, yanchor: 'bottom' } as const
      const bars = [
        { ...UNDER, title: { text: 'Count' }, highlight: 'near' },
        { orientation: 'h', title: { text: 'Count', side: 'top' }, highlight: 'above' },
        { ...UNDER, len: 0.5, x: 0, xanchor: 'left', thickness: 10, ticks: 'outside', tickvals: [12.5, 25, 37.5, 50], ticktext: ['½×', '1×', '1.5×', '2×'], title: { text: 'vs. average', side: 'bottom' }, highlight: 'below' },
      ] as const
      const figure = (n: number): InteractFixture['props'] => {
        if (n === 3) {
          const days = daysFigure(() => 0)
          const [heat] = days.data as { colorbar?: object }[]
          return { ...days, data: [{ ...heat, colorbar: { ...UNDER, thickness: 10, outlinewidth: 0, highlight: 'near' } }] as unknown as PlotProps['data'] }
        }
        return {
          data: [{
            type: 'heatmap', x: months, y: [2020, 2021, 2022, 2023, 2024], ygap: 2, colorscale: 'Viridis', zmin: 0, zmax: 50,
            z: [0, 1, 2, 3, 4].map(r => months.map((_, c) => r * 12 + c)),
            colorbar: bars[n] as object,
          }],
          layout: { ...baseLayout, height: 320, margin: { t: 20, r: 10, b: 30, l: 50 }, hovermode: 'closest', yaxis: { dtick: 1 } },
          config,
        }
      }
      return {
        id: 'colorbar-h',
        title: "A horizontal colorbar (`colorbar.orientation: 'h'`): under the plot, the whole width to the heatmap",
        note: "under the plot on the figure (`yref: 'container'`, `y: 0`: the x axis's labels stay over it), its title past its right end; \"next\": over the plot (plotly's default place) with `'above'`, a short one with ratio ticks and `'below'`, then crashes' /days. Hover, drag along or tab to and arrow it, as the vertical one",
        svgOnly: true,
        width: 600,
        colorbarEvents: true,
        props: figure(0),
        next: (_, n) => figure(n % 4),
      } satisfies InteractFixture
    })(),
    legendShapes('legend-shapes', 'Shapes as legend items (`shapes[].showlegend`)', "a swatch hides or shows its holiday's marks; the label is the app's (`label.click: false`)", { click: false }),
    legendShapes('legend-shapes-pin', 'Shapes as legend items, the label pinning (the default)', "a shape's item isn't pinned"),
    (fx => ({
      ...fx,
      props: {
        ...fx.props,
        legendTip: (item, target) => target === 'swatch'
          ? item.hidden ? `Mark ${item.trace} on each row` : `Hide ${item.trace}'s marks`
          : `Line the rows up on ${item.trace}`,
      },
    }))(legendShapes('legend-tips-fn', "`legendTip`: tips from each item's state (crashes' /days)", "the swatch's tip says what a click will do (mark a holiday while it's hidden, hide its marks while it's shown); the label's is the app's text", { click: false })),
    {
      id: 'legend-group-hover',
      title: "`legend.label.hover: 'group'`: a label lights up its device (`legendgroup`), the swatch its own line",
      note: "awair's legend: a device's PM2.5 and CO₂ share its group. A swatch's click is the app's (`onLegendItem` returns false): it doesn't pin",
      legendEvents: true,
      legendVeto: 'swatch',
      props: { data: devices, layout: { ...baseLayout, legend: { label: { hover: 'group' } } }, config },
    },
  ]
}

/** path's rides by month: a year per trace, and each month's mean over the years (`layout.groupmeans`, in the theme's
 *  colors), '20 left out. "next" hides '25 (`legendonly`), then shows it. */
function byMonthMeans(): InteractFixture {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const years = Array.from({ length: 8 }, (_, k) => 2018 + k)
  // `groupmean` is pltly's: not in plotly's types
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data: any[] = years.map(year => ({
    type: 'bar',
    name: `'${String(year).slice(2)}`,
    x: months,
    // the last year: through Oct
    y: months.map((_, i) => year === 2025 && i > 9 ? null : Math.round((year === 2020 ? 20 : 60) + 8 * Math.sin((i - 3) * Math.PI / 6) + ((year * 7 + i * 11) % 13))),
    ...year === 2020 && { groupmean: false },
  }))
  return {
    id: 'by-month-means',
    title: "`layout.groupmeans`: each month's mean over the years (SVG only)",
    note: "a line across each month's bars at its mean over the years shown, '20 left out (`groupmean: false`); hover a month: the title adds the mean (`groupmeans.hovertemplate`). Hovering or pinning a year leaves the lines alone, though its bars narrow; \"next\" hides '25 (`legendonly`), which moves them, then shows it",
    svgOnly: true,
    props: {
      data,
      layout: { ...baseLayout, barmode: 'group', hovermode: 'x unified', groupmeans: { hovertemplate: 'avg %{groupmean:.1f}' } },
      activeStyle: () => ({ width: 0.04 }),
    },
    next: (props, n) => n % 2 ? { ...props, data: props.data!.map(t => t.name === "'25" ? { ...t, visible: 'legendonly' } : t) } : props,
  }
}

/** path's by-month plots: 15 years' bars by month, the active year's values over its (narrowed) bars. `constraintextto:
 *  'position'` (pltly's) lets them be as wide as a month, less a gap, not a quarter of one (plotly's, `'bar'`). */
function barLabelsPosition(): InteractFixture {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const years = Array.from({ length: 15 }, (_, k) => 2011 + k)
  const rides = (year: number, m: number) => 1000 * Math.round(300 + 40 * Math.sin((m - 2) * Math.PI / 6) + ((year * 13 + m * 7) % 30) - (year === 2020 && m > 2 ? 180 : 0))
  const figure = (to: 'position' | 'bar', active = '2016', means = false): InteractFixture['props'] => ({
    data: years.map(year => ({ type: 'bar' as const, name: String(year), x: months.map((_, m) => m + 1), y: months.map((_, m) => rides(year, m)) })),
    layout: {
      ...baseLayout,
      height: 260,
      // (room over the tallest bars for their labels, which aren't clipped to the plot)
      margin: { ...baseLayout.margin, t: 24 },
      barmode: 'group',
      xaxis: { tickmode: 'array', tickvals: months.map((_, m) => m + 1), ticktext: months },
      // (one size for the year's labels, the smallest any needs)
      uniformtext: { mode: 'show', scope: 'trace' },
      // B&T's: each month's mean (a label a line would run through lifts past it)
      ...means && { groupmeans: {} },
    },
    activeStyle: (t: { y?: number[] }) => ({
      width: 0.25,
      zorder: 100,
      text: (t.y ?? []).map(v => `<b>${Math.round(v / 1000)}k</b>`),
      textposition: 'outside',
      textfont: { size: 14 },
      cliponaxis: false,
      ...{ constraintextto: to },
    }),
    externalActiveTrace: active,
  })
  return {
    id: 'bar-labels-position',
    title: "Outside bar labels as wide as their position (`constraintextto: 'position'`): path's by-month plots",
    note: "2016 is active (hover or pin another year): its labels fill up to a month's width, less a gap, full size where that fits, all shrunk alike (`uniformtext` `scope: 'trace'`) where it doesn't (a phone); Jan's and Dec's stay inside the plot. \"next\": plotly's `'bar'` (shrunk to a quarter of a month), then 2025 active: its labels shift left together, so Dec's is in the plot; then 2016 with each month's mean (`groupmeans`): a label its month's line would run through (Jan's, Mar's) lifts past it",
    svgOnly: true,
    props: figure('position'),
    next: (_, n) => [figure('position'), figure('bar'), figure('position', '2025'), figure('position', '2016', true)][n % 4],
  }
}

/** crashes' Fatalities by Month, "Avg: 3": each year's 3-year mean, month by month (`layout.groupmeans.window`),
 *  counting the years before the first one drawn (`legendonly`, `showlegend: false`). */
function byMonthTrailing(): InteractFixture {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const value = (year: number, i: number) => Math.round(42 + 10 * Math.sin((i - 3) * Math.PI / 6) + ((year * 7 + i * 11) % 17))
  // `groupmeans` is pltly's: not in plotly's types
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data: any[] = Array.from({ length: 10 }, (_, k) => 2013 + k).map(year => ({
    type: 'bar',
    name: `'${String(year).slice(2)}`,
    x: months,
    y: months.map((_, i) => value(year, i)),
    hovertemplate: '%{y} (3-yr avg %{groupmean:.1f})',
    ...year < 2016 && { visible: 'legendonly', showlegend: false },
  }))
  return {
    id: 'by-month-trailing',
    title: "`layout.groupmeans.window`: each year's 3-year mean, month by month (SVG only)",
    note: "a point over each year's bar at its mean with the 2 years before (from '13: '13–'15 are `legendonly`, unlegended), joined across the years; hover a month: each year's row has its own. Hovering or pinning a year leaves the lines alone",
    svgOnly: true,
    props: {
      data,
      layout: { ...baseLayout, barmode: 'group', hovermode: 'x unified', groupmeans: { window: 3 } },
      activeStyle: () => ({ width: 0.04 }),
    },
  }
}

/** crashes' Car Crash Deaths' unified box: the year's total (an invisible scatter) on the title line. */
function hoverTitleTotal(): InteractFixture {
  const years = [2016, 2017, 2018, 2019, 2020, 2021]
  const kinds: [string, number[]][] = [['Drivers', [10, 9, 12, 8, 11, 13]], ['Passengers', [3, 2, 4, 3, 1, 2]], ['Pedestrians', [14, 15, 11, 16, 12, 14]]]
  const totals = years.map((_, i) => kinds.reduce((s, [, ys]) => s + ys[i], 0))
  // `hoverplacement` is pltly's: not in plotly's types
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const total: any = { type: 'scatter', mode: 'markers', name: 'Total', showlegend: false, x: years, y: totals, marker: { size: 0 }, hovertemplate: '%{y:,.0f} total<extra></extra>', hoverplacement: 'title' }
  return {
    id: 'hover-title-total',
    title: "A total on the unified hover box's title line: `hoverplacement: 'title'`",
    note: "hover a year: the SVG backend's title reads \"'17 · 26 total\", with no Total row; plotly ignores `hoverplacement` and lists Total as a row, as before",
    props: {
      data: [
        ...kinds.map(([name, y]) => ({ type: 'bar' as const, name, x: years, y, hovertemplate: `%{y}<extra>${name}</extra>` })),
        total,
      ],
      layout: {
        ...baseLayout,
        barmode: 'stack',
        hovermode: 'x unified',
        xaxis: { tickmode: 'array', tickvals: years, ticktext: years.map(y => `'${String(y).slice(2)}`) },
      },
    },
  }
}

/** A fixture's props with the shared config under its own; getters kept (a big figure's `data`, made when it's drawn) */
const withConfig = (props: InteractFixture['props']): InteractFixture['props'] => {
  const out = Object.defineProperties({}, Object.getOwnPropertyDescriptors(props)) as InteractFixture['props']
  return Object.defineProperty(out, 'config', { value: { ...config, ...props.config }, enumerable: true, writable: true })
}

export const FIXTURES: InteractFixture[] = FIXTURE_LIST.map(fx => ({ ...fx, props: withConfig(fx.props) }))
