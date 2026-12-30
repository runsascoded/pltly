/**
 * The plotly-subset schema `<SvgPlot>` accepts, and its validator.
 *
 * Inputs are the `data` / `layout` objects consumers already build for plotly (see
 * `specs/svg-backend.md` "API / migration posture"). Every attribute path the renderer understands is
 * listed explicitly below; anything else throws `UnsupportedFeatureError` naming the attribute (e.g.
 * `scatter.fill`), so each chart's migration surfaces its own gaps. `strict: false` downgrades
 * those to `console.warn` (the attribute is then ignored).
 *
 * Attributes marked `IGNORED` are accepted but have no effect (legend bookkeeping, interaction
 * flags, revision keys); they're listed so a consumer's existing figure passes validation. Hover
 * attributes are validated like the rest: `hovermode` (not `'y'`), `hoverinfo` flags,
 * `hovertemplate` / `hovertext` / scatter `text` (only `<br>`, `<b>` and `<extra>` markup), `hoverlabel`,
 * axis `hoverformat` and spikes.
 */
import type { GroupNorm, StackGaps } from './stack'
import { MARKER_SYMBOLS, type MarkerSymbol } from './symbols'
import type { AxisTickMode, AxisValue, ExponentFormat, ShowAffix, TickMode } from './ticks'
import type { RangeMode } from './autorange'
import type { PatternLayout } from './pattern'
import type { LegendTargetConfig } from '../interaction/legend-targets'
import { parseColor } from '../core/color'
import { isColorScale } from './colorscale-check'
import { spanStyle } from './text'

export class UnsupportedFeatureError extends Error {
  constructor(readonly attribute: string, detail?: string) {
    super(`${attribute}${detail ? ` (${detail})` : ''}`)
    this.name = 'UnsupportedFeatureError'
  }
}

export type Datum = number | string | Date | null | undefined
/** A position on an axis. On date axes, `Date`s and epoch ms are read as local time, as in plotly. */
export type AxisInput = AxisValue | Date
export type Visible = boolean | 'legendonly'
/** Steps between points: `'hv'` goes across, then up; `'hvh'` across, up halfway, across. */
export type LineShape = 'linear' | 'hv' | 'vh' | 'hvh' | 'vhv'

export type Dash = 'solid' | 'dot' | 'dash' | 'longdash' | 'dashdot' | 'longdashdot'

export interface HoverLabel {
  bgcolor?: string
  bordercolor?: string
  font?: { size?: number, color?: string, family?: string }
  /** Max name length (`-1`: no limit; default 15, or -1 with a `hovertemplate`). */
  namelength?: number
  align?: 'left' | 'right' | 'auto'
}

interface TraceBase {
  name?: string
  visible?: Visible
  x?: Datum[]
  y?: Datum[]
  showlegend?: boolean
  legendgroup?: string
  legendrank?: number
  /** pltly's: with `legend.placement: 'x'`, the x its legend item stands over (on its `xaxis`, in its units) */
  legendx?: Datum
  /** Whole-trace opacity (marks and legend symbol). */
  opacity?: number
  /** `'all'`, `'none'`, `'skip'`, or `+`-joined `x`/`y`/`z`/`text`/`name`. */
  hoverinfo?: string
  /** `%{x}`, `%{y:,.0f}`, `%{x|%b %Y}`, `%{customdata[0]}`, `%{fullData.name}`, `<br>`, `<b>`, `<extra>…</extra>`; or
   *  one per point. */
  hovertemplate?: string | string[]
  hovertext?: Datum | Datum[]
  /** pltly's (plotly ignores it, and gives the trace a row): `'title'` puts the trace's hover text on a unified
   *  hover box's title line, after the x label (or `unifiedhovertitle`'s text) and a `' · '`, with no row of its
   *  own: a total, a ratio, a projection (`'%{y:,.0f} total<extra></extra>'` on an invisible scatter). Default
   *  `'row'`. Outside unified boxes, the trace's label is as any other's. */
  hoverplacement?: 'row' | 'title'
  customdata?: unknown[]
  /** Draw order: higher on top, across trace types (within one: bars, then scatters). */
  zorder?: number
  /** Default `'x'`; `'x2'` needs `layout.xaxis2`. */
  xaxis?: XAxisId
  /** Default `'y'`; `'y2'` needs `layout.yaxis2`. */
  yaxis?: YAxisId
  hoverlabel?: HoverLabel
  xhoverformat?: string
  yhoverformat?: string
  /** @deprecated No effect in pltly: plotly matches traces across updates by it, pltly redraws from `data`. */
  uid?: string
  /** @deprecated No effect in pltly: templates don't read `%{meta}`. */
  meta?: unknown
}

/** A scatter trace's line (`width` default 2, `dash` `'solid'`, `shape` `'linear'`). */
export interface ScatterLine { color?: string, width?: number, dash?: Dash, shape?: LineShape }

/** pltly: one of a scatter line's `segments`, which restyle it from their `x` on (in data order: e.g. a new color
 *  where the calendar year starts). What it leaves unset is the line's own. The trace stays one trace, for hover, the
 *  legend and pins (plotly needs a trace per style, and then hovers a row for each at the seam). Markers that take
 *  the line's color take the segment's; the legend shows the line's own style. Not with `stackgroup`. */
/** A scatter trace's line, with pltly's `segments`. */
export interface ScatterTraceLine extends ScatterLine {
  /** pltly: see `LineSegment`. */
  segments?: LineSegment[]
}

export interface LineSegment {
  /** Where it starts: an x value (a date string on a date axis, a name on a category axis). */
  x: AxisInput
  color?: string
  dash?: Dash
  width?: number
}

export interface ScatterTrace extends TraceBase {
  type?: 'scatter'
  /** `lines`, `markers` and `text`, joined by `+` in any order, or `'none'`. Default like plotly: `'lines+markers'`
   *  below 20 points, else `'lines'`. */
  mode?: ScatterMode
  line?: ScatterTraceLine
  /** `line`: the markers' outline; `color` defaults to a line color that differs from the marker's, else `#444`,
   *  and `width` to 0. */
  /** `symbol`: `'circle'` (default), or another of `MARKER_SYMBOLS`; the line symbols (`'line-ns'`, `'line-ew'`) are
   *  drawn by `line` alone (its width defaults to 0, as in plotly). `size`: the diameter in px (default 6), or one per
   *  point (a bubble chart), scaled by `sizeref` (default 1) as a diameter (`sizemode: 'diameter'`, the default) or an
   *  area (`'area'`), at least `sizemin`; a missing or non-positive size draws no marker. */
  marker?: {
    color?: string
    size?: number | (number | null)[]
    sizemode?: 'diameter' | 'area'
    sizeref?: number
    sizemin?: number
    opacity?: number
    symbol?: MarkerSymbol
    line?: { color?: string, width?: number }
  }
  connectgaps?: boolean
  /** Labels at the points, with a `text` mode (and hover text either way). */
  text?: Datum | Datum[]
  /** `%{…}` template for the labels, over `x`, `y`, `text` and `customdata`. */
  texttemplate?: string
  /** Where a label sits around its point (default `'middle center'`), clear of its marker. */
  textposition?: ScatterTextPosition | ScatterTextPosition[]
  /** Defaults: `layout.font`'s. */
  /** `shadow`: CSS `text-shadow`, `'auto'` (an outline in a contrasting color) or `'none'`; one or per point. */
  textfont?: { size?: number | number[], color?: string | string[], family?: string, shadow?: string | string[] }
  /** `false`: markers and labels aren't clipped to the plot area. Those outside the axes' ranges are hidden instead,
   *  on every trace on those axes (lines and fills are clipped either way). */
  cliponaxis?: boolean
  /** `'tozeroy'` / `'tozerox'`: to zero on that axis. `'tonexty'` / `'tonextx'`: to the trace shown before this one
   *  (on its y axis and `zorder`), or to zero if none. `'toself'`: closes each run of points. `'tonext'`: both
   *  paths closed, so a trace inside the one before it leaves a hole. */
  fill?: ScatterFill
  /** Default: the line color, else the marker color, else the trace color, at half opacity. */
  fillcolor?: string
  /** Hovering on fills (the default for `'toself'` and `'tonext'`) isn't supported: set `'points'`, or
   *  `hoverinfo: 'skip'`. */
  hoveron?: 'points' | 'fills' | 'points+fills' | 'fills+points'
  /** Stacks this trace onto those before it with the same `stackgroup` (on its y axis, if linear), as plotly's
   *  stacked areas: `fill` defaults to `'tonexty'`, filling down to the trace below. Hover shows the trace's own
   *  value. Vertical stacks only. */
  stackgroup?: string
  /** Per stack (from the first trace that sets it): `'percent'` / `'fraction'` scale each x's total to 100 / 1. */
  groupnorm?: GroupNorm
  /** Per stack: where a trace lacks another's x (or a `y`), 0 (`'infer zero'`, the default) or along its line
   *  (`'interpolate'`). */
  stackgaps?: StackGaps
  /** Stacking direction: only `'v'` (each x's values summed up y). */
  orientation?: 'v'
}

export type ScatterFill = 'none' | 'tozeroy' | 'tozerox' | 'tonexty' | 'tonextx' | 'toself' | 'tonext'

type ModeFlag = 'lines' | 'markers' | 'text'
export type ScatterMode = 'none' | ModeFlag | `${ModeFlag}+${ModeFlag}` | `${ModeFlag}+${ModeFlag}+${ModeFlag}`

export type ScatterTextPosition = `${'top' | 'middle' | 'bottom'} ${'left' | 'center' | 'right'}`

export interface BarTrace extends TraceBase, BarTextAttrs {
  type: 'bar'
  orientation?: 'v' | 'h'
  /** Bar width in position-axis data units (ms on date axes). */
  width?: number | number[]
  offset?: number | number[]
  /** Where the bars start, on the value axis (ignored on category axes, as in plotly; not on date axes). A trace
   *  with a `base` isn't stacked. */
  base?: Datum | Datum[]
  /** Bars of traces in one offset group share a slot at each position, which `group` mode places side by
   *  side; in other modes, traces without one share a slot too. */
  offsetgroup?: string
  /** Offset groups are counted, and slots sized, within an alignment group. */
  alignmentgroup?: string
  /** `opacity`: per bar, or for all (the legend symbol stays opaque, as in plotly). */
  marker?: { color?: string | string[], opacity?: number | (number | null)[], line?: { color?: string, width?: number }, pattern?: PatternLayout }
  /** pltly's, with `layout.groupmeans`: `false` leaves the trace's values out of the means (and out of trailing
   *  windows), e.g. a year that would skew them; its bars are still drawn, and spanned by the lines. Default `true`. */
  groupmean?: boolean
}

/** `layout.groupmeans` (pltly's): lines at the means of grouped bars' values (`groupMeans` / `trailingGroupMeans` give
 *  the numbers). Hovering or pinning a legend item leaves them alone. */
export interface GroupMeansLayout {
  /** Default `true`. */
  visible?: boolean
  /** Unset: one flat line per position, across its group of bars (the first bar's start to the last's end), at the
   *  mean of the drawn bars' values there; a `legendonly` trace, one with `groupmean: false` and a missing value are
   *  left out, and a position with no values gets no line. `n` (a whole number, 1 or more): per trace, the mean of
   *  its value and those of the `n - 1` traces before it in data order, as a point over its bar, joined to the next
   *  drawn trace's at that position (a trailing n-year mean, each year a trace). Windows count `legendonly` traces
   *  too (years before the first drawn one: `legendonly` traces with `showlegend: false`), not those with `groupmean:
   *  false`; a missing value, or too few traces before, leaves the point out, breaking the line. */
  window?: number
  /** Default: the layout's font color, width 3, opacity 1. */
  line?: { color?: string, width?: number, dash?: Dash, opacity?: number }
  /** A wider line under each, so it reads over bars of any color. Default: the paper color, `line.width + 3`,
   *  opacity 0.8; width 0 for none. */
  underlay?: { color?: string, width?: number, opacity?: number }
  /** A unified hover box's title gets this, after the x label and a `' · '`, where the position has a mean (e.g. `'avg
   *  %{groupmean:.1f}'`). `%{groupmean}` is that mean in `xaxis.unifiedhovertitle.text` too, and in a bar trace's
   *  `hovertemplate`, its point's: with `window`, the trace's trailing mean, else the position's. */
  hovertemplate?: string
}

/** `layout.stacktotals` (pltly's): each stack's total past its end. Stacks are a group of bars' drawn segments at a
 *  position (a pair of axes, one orientation); per-stack arrays follow the order positions first appear over the
 *  group's bar traces (`legendonly` ones too, so hiding one doesn't shift them): with traces that share an `x`, its
 *  order. */
export interface StackTotalsLayout {
  /** Default `true`. */
  visible?: boolean
  /** Over `%{total}`, the sum of the stack's drawn segments' values (not `legendonly` traces'), as given (before
   *  `barnorm`). Default `'%{total}'`, formatted as hover formats the value axis's values; e.g. `'%{total:,.0f}'`,
   *  `'%{total:.2s}'`. A stack whose total isn't positive gets none. */
  texttemplate?: string
  /** By stack: its text, in place of `texttemplate`'s (`null`: that one). */
  text?: (string | null)[]
  /** Default: the layout's font. `color`: one, or by stack (`null`: the layout's). */
  font?: { size?: number, color?: string | (string | null)[], family?: string }
  /** Pixels between the stack's end and its total. Default 3 (as plotly's outside bar labels). */
  pad?: number
  /** With `annotationoverlap: 'hide'`, totals take part, at these priorities: `'interest'` (default),
   *  `interestPriority` over each group's totals (1 and up); or one per stack. */
  priority?: 'interest' | number[]
  /** `'hide'` (default): a stack with one nonzero drawn segment drops that bar's label while its total shows (it'd
   *  read the same number), and keeps it where the total gives way in an overlap. `'show'`: keeps it. */
  soletext?: 'hide' | 'show'
}

/** Bar labels, on bars and histograms (a histogram's by bin, from the first nonempty one). */
export interface BarTextAttrs {
  /** Bar labels (also shown on hover, as in plotly). `<br>` and `<b>` markup. */
  text?: Datum | Datum[]
  /** Label template, over `text`: `%{y:.2s}`, `%{x}`, `%{text}`, `%{customdata[0]}`, `%{value}`, `%{label}`. */
  texttemplate?: string
  /** Default `'auto'`: inside if it fits (turned or shrunk if need be), else outside. */
  textposition?: 'inside' | 'outside' | 'auto' | 'none'
  /** Default color: inside, white or `#444` by contrast with the bar; outside, `layout.font.color`. */
  /** `shadow`: CSS `text-shadow`, `'auto'` (an outline in a contrasting color) or `'none'`; one or per point. */
  textfont?: { size?: number | number[], color?: string | string[], family?: string, shadow?: string | string[] }
  /** Degrees, or `'auto'` (default): inside labels turn 90° if that fits better. */
  textangle?: number | 'auto'
  /** Which labels shrink to fit their bar (default `'both'`). */
  constraintext?: 'inside' | 'outside' | 'both' | 'none'
  /** pltly's (plotly ignores it): what an outside label shrinks to fit, when `constraintext` constrains it: its bar's
   *  thickness (`'bar'`, the default, plotly's), or its position's (`'position'`: the space between positions, less a
   *  3px gap, so it can be wider than a thin bar, and one trace's labels don't overlap). A trace's labels shift in
   *  together, rather than run past the plot's ends. */
  constraintextto?: 'bar' | 'position'
  insidetextanchor?: 'end' | 'middle' | 'start'
  /** `false`: labels may overflow the plot area. */
  cliponaxis?: boolean
}

/** A histogram's bins (`xbins` / `ybins`): from `start` to `end`, `size` apart. What's left out is fitted to the data
 *  (plotly `autoBin`), over all the histograms that share bins. */
export interface HistogramBins {
  start?: number
  end?: number
  size?: number
}

/** Counts (or sums, means, …) of `x` in bins, drawn as bars; with `orientation: 'h'` (the default with only `y`), of
 *  `y`. On a linear position axis only. Hover shows each bin's span (rounded to the data's precision), or its one
 *  value; events report `binNumber` and the data in the bin (`pointNumbers`), not `pointNumber`. */
export interface HistogramTrace extends TraceBase, BarTextAttrs {
  type: 'histogram'
  orientation?: 'v' | 'h'
  /** What a bin's value is, over the other coordinate's values (default `'count'`, which ignores them). */
  histfunc?: 'count' | 'sum' | 'avg' | 'min' | 'max'
  /** The values as a share of the total (`'percent'`, `'probability'`), or per unit of bin width (`'density'`,
   *  `'probability density'`). */
  histnorm?: '' | 'percent' | 'probability' | 'density' | 'probability density'
  /** Running totals, `'increasing'` (default) or `'decreasing'`; `currentbin`: whether a bin's own value is in its total
   *  (`'include'`, the default), not (`'exclude'`), or half of it (`'half'`). */
  cumulative?: { enabled?: boolean, direction?: 'increasing' | 'decreasing', currentbin?: 'include' | 'exclude' | 'half' }
  xbins?: HistogramBins
  ybins?: HistogramBins
  /** How many bins to aim for, when there's no `size` (a "nice" size near the span over it). */
  nbinsx?: number
  nbinsy?: number
  /** Histograms with one `bingroup` share bins. Outside `barmode: 'overlay'`, those on one pair of axes with one
   *  orientation always do. */
  bingroup?: string
  offsetgroup?: string
  alignmentgroup?: string
  marker?: BarTrace['marker']
}

/**
 * A scatter plotly draws with WebGL, for many points: here, on a canvas over the plot area (in `sceneToSvg`, as SVG).
 * Like `scatter`'s lines and markers, but always clipped to the plot area, above every other trace, and hovered as
 * plotly's WebGL hover does (the distance to a point's center, not its edge). No labels (`text` mode), fills, stacks,
 * `zorder` or `cliponaxis`; `text` is hover text. `line.dash` names a dash, scaled by the line width as plotly's
 * WebGL lines do.
 */
export interface ScatterGlTrace extends Omit<TraceBase, 'zorder'> {
  type: 'scattergl'
  /** `lines`, `markers`, both, or `'none'`. Default like `scatter`'s. */
  mode?: 'none' | 'lines' | 'markers' | 'lines+markers' | 'markers+lines'
  line?: ScatterLine
  marker?: ScatterTrace['marker']
  connectgaps?: boolean
  /** Hover text. */
  text?: Datum | Datum[]
}

/**
 * A trace's colorbar (plotly `colorbar`): vertical, on the paper (`x` / `y` in plot fractions), its title above or
 * below the bar. Its ticks and labels take an axis's tick attributes.
 */
export interface ColorBar {
  /** pltly's: hovering the bar (or dragging along it, or its arrow keys) at a value picks out the cells near it
   *  (`'near'`, the default: within `highlightband`), at or above it (`'above'`) or at or below it (`'below'`), and
   *  fades the rest; `false`: off. Cells match by their color's value (z clamped to the color range). */
  highlight?: 'near' | 'above' | 'below' | false
  /** pltly's: `'near'`'s half-width, a fraction of the color range (default 0.05: the value ± 5%). */
  highlightband?: number
  /** `'v'` (default): the bar stands beside the plot, its scale running up; `'h'`: it lies along the plot (over it by
   *  default; under it with `yref: 'container'`, `y: 0`), its scale running left to right, its ticks under it. */
  orientation?: 'v' | 'h'
  /** Default 30 (px), or a fraction of the plot's width (`'h'`: height) with `thicknessmode: 'fraction'`. */
  thickness?: number
  thicknessmode?: 'pixels' | 'fraction'
  /** Default 1 (the plot's height; `'h'`: width), or px with `lenmode: 'pixels'`. */
  len?: number
  lenmode?: 'fraction' | 'pixels'
  /** `'paper'` (default): `x` is a fraction of the plot area's width; `'container'`: of the figure's, and the bar
   *  reserves its side's margin (as a container-referenced legend does), so the plot and its axes keep clear of it. */
  xref?: 'paper' | 'container'
  /** As `xref`, for `y`: e.g. `orientation: 'h'`, `yref: 'container'`, `y: 0` puts the bar along the figure's foot,
   *  under the x axis. */
  yref?: 'paper' | 'container'
  /** Default 1.02 (`'container'`: 1), anchored `'left'` (`'container'`: `'right'`); `'h'`: 0.5, `'center'`. */
  x?: number
  /** Default 0.5, anchored `'middle'`; `'h'`: 1.02 anchored `'bottom'` (over the plot), or with `yref: 'container'`
   *  1 anchored `'top'`. */
  y?: number
  xanchor?: 'left' | 'center' | 'right'
  yanchor?: 'top' | 'middle' | 'bottom'
  /** Padding inside the background, px (default 10). */
  xpad?: number
  ypad?: number
  /** Around the bar (default 1, `'#444'`). */
  outlinewidth?: number
  outlinecolor?: string
  /** Around the whole colorbar (default 0, `'#444'`). */
  borderwidth?: number
  bordercolor?: string
  bgcolor?: string
  /** Its font defaults to the tick font's family, 1.2× its size. `side`: `'top'` (the default) or `'bottom'` of a
   *  vertical bar; over a horizontal one (`'top'`), under its labels (`'bottom'`), or past its right end (`'right'`, the
   *  default) */
  title?: { text?: string, font?: { size?: number, color?: string, family?: string }, side?: 'top' | 'bottom' | 'right' }
  tickmode?: TickMode
  nticks?: number
  dtick?: number | string
  tick0?: number
  tickvals?: number[]
  ticktext?: string[]
  tickformat?: string
  exponentformat?: ExponentFormat
  separatethousands?: boolean
  minexponent?: number
  tickprefix?: string
  ticksuffix?: string
  showtickprefix?: ShowAffix
  showticksuffix?: ShowAffix
  tickfont?: { size?: number, color?: string, family?: string }
  tickangle?: number | 'auto'
  /** Default `''` (none). */
  ticks?: '' | 'outside' | 'inside'
  ticklen?: number
  tickwidth?: number
  tickcolor?: string
  showticklabels?: boolean
}

/** plotly's named colorscales, or `[fraction, color]` stops from 0 to 1. */
export type ColorScaleInput = 'Greys' | 'YlGnBu' | 'Greens' | 'YlOrRd' | 'Bluered' | 'RdBu' | 'Reds' | 'Blues' | 'Picnic' | 'Rainbow' | 'Portland' | 'Jet' | 'Hot' | 'Blackbody' | 'Earth' | 'Electric' | 'Viridis' | 'Cividis' | [number, string][]

/**
 * A grid of values as colored cells (plotly `heatmap`): `z`'s rows run along y, its columns along x. `x` / `y` give
 * the cells' centers (or their bounds, one more than the cells), else they're every `dx` from `x0` (default 0 and 1).
 * Empty cells (non-numbers) are transparent. Hover shows `x`, `y` and `z` (`%{z}` in templates); per-cell `text`,
 * `hovertext` and `customdata` are `z`-shaped. Not in the legend.
 */
export interface HeatmapTrace extends Omit<TraceBase, 'hovertext' | 'showlegend'> {
  type: 'heatmap'
  z: Datum[][]
  x0?: AxisInput
  dx?: number
  y0?: AxisInput
  dy?: number
  /** `z`'s rows run along x. */
  transpose?: boolean
  /** The color range: the values' extent unless both `zmin` < `zmax` are set (`zauto: false`); `zmid` centers it. */
  zmin?: number
  zmax?: number
  zauto?: boolean
  zmid?: number
  /** Default `'RdBu'`. */
  colorscale?: ColorScaleInput
  reversescale?: boolean
  /** Default true. */
  showscale?: boolean
  colorbar?: ColorBar
  /** `'fast'`: a pixel a cell, stretched with the browser's smoothing (crisp cells where there's no canvas: SSR,
   *  `sceneToSvg` outside a browser); plotly's interpolating `'best'` isn't supported. */
  zsmooth?: false | 'fast'
  /** Gaps between cells, px. */
  xgap?: number
  ygap?: number
  /** Whether empty cells hover (default true). */
  hoverongaps?: boolean
  /** pltly's (plotly ignores it): a hovered cell's row, column, or both (a mouse over it, the keyboard on it, or a
   *  finger on it; else a pinned cell's), highlighted so they show past a finger over the cell. The column carries
   *  down the other panels on the heatmap's x axis as a light band (the row along those on its y axis), each other
   *  trace's point there marked; a point hovered or pinned in one of those (a line's, under the heatmap) picks the
   *  heatmap's column (row) at it. Which of them (`'row+column'`: the other cells faded, `fade`'s default), or how
   *  (`HoverCrossStyle`: the styles mix). Default `'none'`. */
  hovercross?: HoverCrossShow | HoverCrossStyle
  text?: Datum[][]
  hovertext?: Datum[][]
  zhoverformat?: string
  showlegend?: false
  /** None (plotly's heatmaps have no markers): typed so that code reading the other traces' `marker` off a
   *  `Partial<Trace>` (every other trace type has one) still typechecks. */
  marker?: undefined
}

/** Which of a hovered cell's row and column a heatmap's `hovercross` shows */
export type HoverCrossShow = 'none' | 'row' | 'column' | 'row+column' | 'column+row'

/** How a heatmap's `hovercross` shows its row and column: any of these, each with a strength */
export interface HoverCrossStyle {
  /** Default `'row+column'`. */
  show?: HoverCrossShow
  /** How much the other cells dim (veiled in the background's color), 0–1. Default 0.25; `false`: not at all. */
  fade?: number | false
  /** How much the row's and column's cells lighten (toward white), 0–1: their own colors, the ones being read, so keep
   *  it mild. `true`: 0.15. Default off. */
  brighten?: number | boolean
  /** px the column is drawn wider than its cells (the row taller), over its neighbors: a column under 2px wide (a day
   *  of a year, on a phone) shows. Its band down other panels widens too. `true`: 4. Default off. */
  widen?: number | boolean
  /** Rails along the row's and column's edges, outside them, px wide, in the font's color. `true`: 1. Default off. */
  outline?: number | boolean
}

export type Trace = ScatterTrace | ScatterGlTrace | BarTrace | HistogramTrace | HeatmapTrace

/** The axes a plot can have. `y2` shares the plot area with `y` (`yaxis2: { overlaying: 'y' }`), or has a panel of its
 *  own (its `domain`); `x2` has a panel of its own. A plot area (subplot) is each pair of axes a trace is on. */
export type XAxisId = 'x' | 'x2'
export type YAxisId = 'y' | 'y2'
export type AxisId = XAxisId | YAxisId

/** The x axis a trace is on. */
export const xAxisIdOf = (t: Trace): XAxisId => t.xaxis === 'x2' ? 'x2' : 'x'
/** The y axis a trace is on. */
export const yAxisIdOf = (t: Trace): YAxisId => t.yaxis === 'y2' ? 'y2' : 'y'

/** What every axis takes (`layout.xaxis`, `yaxis` and `yaxis2`); each adds its own `side`, `anchor` and
 *  `overlaying` (`XAxisLayout`, `YAxisLayout`, `Y2AxisLayout`). */
export interface AxisLayout {
  /** `false`: no ticks, labels, lines or title, and no margin for them; the range (and panning) stay. */
  visible?: boolean
  /** Autotyped when absent (plotly `axis_autotype`: mostly-date → date, mostly-text → category). On `'log'` axes, as
   *  plotly's: `range`, annotations and images are in log10 units; data, `tickvals` and shapes in data units. Data at
   *  or below zero isn't drawn there (gaps in lines; plotly runs lines off the plot to them), nor are bars or
   *  stacks. */
  type?: 'linear' | 'log' | 'date' | 'category'
  /** Category order: first-seen over the traces (`'trace'`, plotly's default) only. */
  categoryorder?: 'trace'
  /** Degrees (plotly `modHalf` into (-180, 180]), or `'auto'` (default): x labels rotate to the first
   *  `autotickangles` entry that stops them overlapping. */
  tickangle?: number | 'auto'
  /** Default `[0, 30, 90]` (x axes with `tickangle: 'auto'`). */
  autotickangles?: number[]
  /** Push the margins to fit the tick labels and title (plotly `automargin: true`). */
  automargin?: boolean
  /** One end `null`: that end autoranges and the other is fixed (plotly's partial autorange; `autorange` then defaults
   *  to `'max'` / `'min'`). */
  range?: [AxisInput | null, AxisInput | null]
  /** A drag (`layout.dragmode` `'pan'` / `'zoom'`) doesn't move this axis. */
  fixedrange?: boolean
  /** plotly's: the axis shows nothing below this (in `range`'s units: a date axis's, dates). A range past it, given or
   *  autoranged, is cut there; a pan stops at it (plotly's narrows), and a zoom out goes no further (pltly's drags
   *  keep their span, shifted back in). */
  minallowed?: AxisInput
  /** As `minallowed`, above */
  maxallowed?: AxisInput
  /** A pan's or zoom's ranges stay until this (or `layout.uirevision`) or the axis's `range` changes. */
  uirevision?: unknown
  /** `'max'` / `'min'`: only that end autoranges, the other is `range`'s (when its other end is `null`: plotly
   *  autoranges both ends otherwise). */
  autorange?: boolean | 'min' | 'max'
  rangemode?: RangeMode
  /** `'sync'` (an overlaying `yaxis2`): its ticks go where `y`'s are, labeled with its own values there, and it draws
   *  no grid of its own (`dtick` / `tick0` are ignored). See `Y2AxisLayout.syncround`, for round labels. On an axis
   *  that overlays none, `'auto'`. */
  tickmode?: AxisTickMode
  nticks?: number
  /** A number (log axes: log10 units), `'M<n>'` (date axes: every `n` months), or on log axes `'L<f>'` (every `f`, in
   *  data units), `'D1'` (every digit between powers of 10) or `'D2'` (2 and 5). */
  dtick?: number | string
  tick0?: AxisInput
  tickformat?: string
  tickvals?: AxisInput[]
  ticktext?: string[]
  exponentformat?: ExponentFormat
  separatethousands?: boolean
  minexponent?: number
  /** Before / after each tick and hover label, except `ticktext`. */
  tickprefix?: string
  ticksuffix?: string
  showtickprefix?: ShowAffix
  showticksuffix?: ShowAffix
  showgrid?: boolean
  gridcolor?: string
  gridwidth?: number
  griddash?: Dash
  zeroline?: boolean
  zerolinecolor?: string
  zerolinewidth?: number
  showline?: boolean
  linecolor?: string
  linewidth?: number
  ticks?: 'outside' | ''
  ticklen?: number
  tickwidth?: number
  tickcolor?: string
  tickfont?: { size?: number, color?: string, family?: string }
  showticklabels?: boolean
  title?: string | {
    text?: string
    font?: { size?: number, color?: string, family?: string }
    /** Pixels between the tick labels and the title (default: a fixed distance from the axis). */
    standoff?: number
  }
  /** Fraction of the area inside the margins that the axis spans (default `[0, 1]`). An overlaying `yaxis2` has
   *  `yaxis`'s. */
  domain?: [number, number]
  /** Keeps this axis's units per pixel at `scaleratio` times the other's (plotly's scale constraint), by widening the
   *  range of whichever needs it (`constrain: 'range'`), toward `constraintoward`: e.g. `yaxis: { scaleanchor: 'x' }`
   *  for a square cell. */
  scaleanchor?: AxisId | false
  /** Default 1. */
  scaleratio?: number
  /** Only `'range'` (plotly's default): constraints widen ranges, not shrink domains. */
  constrain?: 'range'
  /** Axis-wide default color (lines, ticks, labels), plotly `ax.color`. */
  color?: string
  /** d3 format for hover labels (default: `tickformat`, with hover precision). */
  hoverformat?: string
  /** `hovermode: 'x unified'`'s box title on the x axis (plotly ≥3.1): a template over `%{x}`, the raw value (a date
   *  string on date axes, so `%{x|%b %Y}`). Default: the hover label (`hoverformat`, or the tick label). */
  unifiedhovertitle?: { text?: string }
  showspikes?: boolean
  /** `toaxis`, `across`, `marker`, `+`-joined. */
  spikemode?: string
  spikethickness?: number
  spikecolor?: string
  spikedash?: Dash
  spikesnap?: 'data' | 'cursor' | 'hovered data'
  /** Minor ticks and gridlines, between the major ones (drawn when `ticks` or `showgrid` is, or a style of theirs is
   *  set). */
  minor?: MinorAxisLayout
}

/** An axis's `minor`. */
export interface MinorAxisLayout {
  /** Default: `'array'` if `tickvals`, `'linear'` if `dtick`, else `'auto'`. */
  tickmode?: TickMode
  /** `'auto'`: about this many per major interval (default 5). */
  nticks?: number
  /** As the axis's `dtick`; `'auto'` fits one that divides the major ticks' (log axes: `'D1'` under powers of 10). */
  dtick?: number | string
  /** Default: the major ticks' (`'auto'`), or 0 (`'linear'`). */
  tick0?: AxisInput
  tickvals?: AxisInput[]
  /** Default `'outside'` if `ticklen`, `tickwidth` or `tickcolor` is set, else none. */
  ticks?: 'outside' | ''
  /** Default: the axis's `ticklen` × 0.6. */
  ticklen?: number
  /** Default: the axis's `tickwidth`. */
  tickwidth?: number
  /** Default: the axis's `tickcolor`. */
  tickcolor?: string
  /** Default `true` if `gridcolor`, `gridwidth` or `griddash` is set. */
  showgrid?: boolean
  /** Default: the axis's `gridcolor`, 67% of the way to the background (themeable: `--pltly-minor-grid`). */
  gridcolor?: string
  /** Default: the axis's `gridwidth`. */
  gridwidth?: number
  /** Default: the axis's `griddash`. */
  griddash?: Dash
}

/** `layout.xaxis`, `layout.xaxis2`. */
export interface XAxisLayout extends AxisLayout {
  /** Only `'bottom'` (plotly's default for x). */
  side?: 'bottom'
  /** The y axis whose plot area's bottom it's drawn on (default: the first y axis in use). */
  anchor?: YAxisId
  /** Where a constraint keeps the range (default `'center'`). */
  constraintoward?: 'left' | 'center' | 'right'
}

/** What `yaxis` and `yaxis2` share: the return type for a helper that builds either, whose caller adds `yaxis2`'s
 *  `overlaying` / `syncround`. */
export interface YAxisBase extends AxisLayout {
  /** Which side the labels and title go on (default `'left'`). */
  side?: 'left' | 'right'
  /** The x axis whose plot area's side it's drawn on (default: the first x axis in use). */
  anchor?: XAxisId
  /** Where a constraint keeps the range (default `'middle'`). */
  constraintoward?: 'bottom' | 'middle' | 'top'
}

/** `layout.yaxis`. */
export interface YAxisLayout extends YAxisBase {
  /** Only `false`: `yaxis2` can overlay `yaxis`, not the other way around. */
  overlaying?: false
}

/** `layout.yaxis2`. */
export interface Y2AxisLayout extends YAxisBase {
  /** `'y'` draws it in `y`'s plot area, on its own scale. Without, it's a panel of its own (plotly subplot `xy2`),
   *  spanning its `domain`, e.g. stacked above or below `y`'s. */
  overlaying?: 'y' | false
  /** pltly: with `tickmode: 'sync'`, an autoranged linear y2 stretches its range until the values at `y`'s ticks are
   *  round (multiples of 1, 2, 2.5 or 5 × 10ⁿ, the smallest step its data fits in), its zero at `y`'s when both
   *  show one. Plotly leaves them where they fall (e.g. 0, 7.46, 14.9). `alignDualAxes` (`pltly/plotly`) does much
   *  the same from the app, for either backend, choosing both axes' ticks (and so moving `y`'s too). */
  syncround?: boolean
}

export interface LegendLayout {
  orientation?: 'v' | 'h'
  x?: number
  y?: number
  /** `'paper'` (default): `x` / `y` are fractions of the plot area, and the legend pushes the margins to fit.
   *  `'container'`: fractions of the figure, and the legend reserves its side of the margins (plotly's
   *  `expandMargin`). */
  xref?: 'paper' | 'container'
  yref?: 'paper' | 'container'
  xanchor?: 'auto' | 'left' | 'center' | 'right'
  yanchor?: 'auto' | 'top' | 'middle' | 'bottom'
  /** Height to scroll past: px, or up to 1 a share of the plot's height (the figure's, if horizontal or
   *  above / below the plot). Default 1, or 0.5 for the figure's. A px value over the figure's height
   *  lets the legend run past its bottom. */
  maxheight?: number
  /** pltly's (plotly ignores it): what a vertical legend taller than `maxheight` does. `'scroll'` (default, as
   *  plotly); `'shrink'` first takes the space between rows down (to their text's height), then the font (to
   *  9px, or the legend's own size if smaller), and scrolls only if that isn't enough. */
  overflow?: 'scroll' | 'shrink'
  /** pltly's (plotly ignores it): where a scrolling legend starts, until scrolled by hand. `'end'` shows the
   *  last entries (e.g. the latest year). Default `'start'`. */
  scrollstart?: 'start' | 'end'
  traceorder?: 'normal' | 'reversed' | 'grouped' | 'reversed+grouped' | 'grouped+reversed'
  tracegroupgap?: number
  entrywidth?: number
  entrywidthmode?: 'pixels' | 'fraction'
  /** The symbols' slot, in px: lines and fills span it, marker and bar squares are centered in it. Default 30, as
   *  in plotly, whose minimum is 30; pltly's goes down to 8 (squares and markers then shrink to fit). */
  itemwidth?: number
  /** pltly's (plotly ignores it): px from each entry's symbol to its text, measured from the symbol as drawn (a
   *  line's end, a square's edge). In a vertical or grouped legend, the texts line up at the farthest of them.
   *  Default: plotly's text position, 10px past the slot. */
  itemtextgap?: number
  /** pltly's (plotly ignores it), for horizontal legends without groups: `'balanced'` keeps plotly's number of
   *  entries per row but spreads them evenly over the rows (26 at up to 7 a row: 7, 7, 6, 6, not 7, 7, 7, 5);
   *  `'fill'` also spreads each row's entries across the legend's width. With `xref: 'container'`, the rows can
   *  run to the figure's edge (from the anchor), not only the plot area's width. */
  rows?: 'balanced' | 'fill'
  font?: { size?: number, color?: string, family?: string }
  bgcolor?: string
  bordercolor?: string
  borderwidth?: number
  /** `false`: no legend, as `layout.showlegend: false` (the unified hover box still takes its `font`, `bgcolor` and
   *  `bordercolor`). */
  visible?: boolean
  /** What clicking an entry does: `'toggleothers'` (pltly's default) solos its trace, which a second click (or
   *  clicking outside) undoes; `'toggle'` (plotly's default) hides or shows it; `false`, nothing (as
   *  `disableSoloTrace`). The default for `swatch.click` and `label.click`. */
  itemclick?: 'toggleothers' | 'toggle' | false
  /** pltly's (plotly ignores it): what the swatch does, apart from the label. `click`: `'pin'` (as `'toggleothers'`),
   *  `'toggle'` (the swatch hollow while its trace is hidden) or `false`; `hover`: highlight the `'trace'` (default),
   *  its `'group'` (every trace in its `legendgroup`), or nothing; `tip`: a tooltip while the mouse is on it
   *  (`%{name}`: the item's name). When they differ from the label's, each has its own hit region. */
  swatch?: LegendTargetConfig
  /** pltly's (plotly ignores it): what the label (the entry's text) does; as `swatch` */
  label?: LegendTargetConfig
  /** pltly's (plotly ignores it): when the swatch or the label toggles, a last entry, "Hide all" (or "Show all" when
   *  every trace is hidden) */
  showall?: boolean
  /** pltly's (plotly ignores it): `'x'`, a strip right above the plot, where each item with a `legendx` (traces' and
   *  shapes') stands over its x, a line (its pole) down to the plot; where they'd overlap, items stack in tiers, and
   *  no pole crosses an item. Items without an x (or off the axis's range) go where they fit, from the side `x` /
   *  `xanchor` give. `y`, `yanchor`, `orientation` and `maxheight` don't apply. Default `'box'`: plotly's. */
  placement?: 'box' | 'x'
  /** pltly's, with `placement: 'x'`: `'bent'`, items in the fewest rows that hold them, each as near over its x as it
   *  goes, its pole dropping (through gaps in the rows below) to a band over the plot, across it in a lane of its own
   *  to its x, then down: fewer rows than `'straight'`'s tiers (the default: each item right over its x) where items
   *  crowd, as on a phone. */
  poles?: 'straight' | 'bent'
  /** pltly's, with `poles: 'bent'`: the band holds at least this many lanes (4px each; default 0), even where fewer
   *  poles bend. The band grows for more, once, and then keeps its height while items' x's move (the same items, at the
   *  same width), so the plot only moves the first time a layout needs another lane: an app whose x's change
   *  (aligning on a day, say) sets this to the most lanes its layouts need, and the plot never moves. A floor, not
   *  lanes to spare past the first layout's: a page loaded in any of its states draws the plot at the same height. */
  minlanes?: number
  /** `false`: double-clicking an entry doesn't un-solo. */
  itemdoubleclick?: false
  /** @deprecated No effect in pltly: clicks solo a trace (with the traces of its `legendgroup` that aren't in the
   *  legend), and grouped entries aren't clicked as a group. */
  groupclick?: 'toggleitem' | 'togglegroup'
  /** @deprecated No effect in pltly: legend clicks don't change traces' `visible`, so there's nothing to keep. */
  uirevision?: unknown
}

/** `layout.uniformtext`: bar labels take the size of the one that shrinks most to fit its bar (in their `scope`). */
export interface UniformText {
  /** Labels that would shrink below `minsize`: `'hide'` drops them, `'show'` draws them past their bars.
   *  Default `false`: each label has its own size, and none is dropped (`minsize` and `scope` don't apply). */
  mode?: false | 'hide' | 'show'
  /** Default 0. Labels with a smaller font start from this size. */
  minsize?: number
  /** pltly's: which labels share a size. `'plot'` (plotly's): every bar trace's. `'trace'`: each trace's, so a
   *  trace of short labels in tall segments doesn't shrink to another's long ones. `'label'`: each as large as fits
   *  its bar (`mode: false`'s sizes, with `minsize` dropping the smallest). Labels below `minsize` don't count
   *  toward their scope's size. Default `'plot'`; plotly ignores it. */
  scope?: 'plot' | 'trace' | 'label'
}

/** `layout.title` (container- or paper-referenced; `automargin` isn't supported). */
export interface TitleLayout {
  /** `<br>` and `<b>` (other pseudo-HTML isn't supported). */
  text?: string
  font?: { size?: number, color?: string, family?: string }
  x?: number
  /** Default `'auto'`: centered in the top margin. */
  y?: number | 'auto'
  xanchor?: 'auto' | 'left' | 'center' | 'right'
  yanchor?: 'auto' | 'top' | 'middle' | 'bottom'
  xref?: 'container' | 'paper'
  yref?: 'container' | 'paper'
  pad?: { t?: number, r?: number, b?: number, l?: number }
  automargin?: false
}

/** One of `layout.shapes`: a line or a rect. */
export interface ShapeLayout {
  /** Default `'path'` with a `path`, else `'rect'`. */
  type?: 'line' | 'rect' | 'path'
  /** The axis (default), or `'paper'`: fractions of the plot area, from its left / bottom. */
  xref?: XAxisId | 'paper'
  yref?: YAxisId | 'paper'
  x0?: AxisInput | null
  x1?: AxisInput | null
  y0?: AxisInput | null
  y1?: AxisInput | null
  /** `type: 'path'`: an SVG path of absolute `M L H V Q C T S Z` commands, in the refs' units (dates with `_` for the
   *  space), or px with `*sizemode: 'pixel'`. */
  path?: string
  /** `'pixel'`: `x0` / `x1` (a path's x values) are px right of `xanchor`; `ysizemode`'s, px up from `yanchor`.
   *  Default `'scaled'`: in the ref's units. */
  xsizemode?: 'scaled' | 'pixel'
  ysizemode?: 'scaled' | 'pixel'
  xanchor?: AxisInput
  yanchor?: AxisInput
  /** `'below'`: under the gridlines. `'above'` (default): over the traces and axes. */
  layer?: 'above' | 'below'
  opacity?: number
  fillcolor?: string
  /** Default: 2px, solid, black. */
  line?: { color?: string, width?: number, dash?: Dash }
  /** `'legendonly'`: not drawn, but in the legend (a shape's item toggled off) */
  visible?: boolean | 'legendonly'
  /** The app's own label, e.g. to find its shapes in the layout; with `showlegend`, its legend item's text. */
  name?: string
  /** A legend item for the shape (named `name`; a line for a line, else a square in its fill). Its `legendgroup`'s
   *  shapes without one hide and show with it (`legend.swatch.click: 'toggle'`). */
  showlegend?: boolean
  legendgroup?: string
  legendrank?: number
  /** pltly's: with `legend.placement: 'x'`, the x its legend item stands over (on its `xref` axis; `'paper'`: a
   *  fraction of the plot's width) */
  legendx?: Datum
  /** Only `false`: shapes can't be dragged. */
  editable?: false
}

/** One of `layout.images`: a picture placed on the axes or the plot area. */
export interface ImageLayout {
  /** A URL; plotly inlines non-`data:` ones, this links them. Without one, the image isn't drawn. */
  source?: string
  /** `'paper'` (default): fractions of the plot area, from its left / bottom; or an axis, whose units `sizex` /
   *  `sizey` are then in too. */
  xref?: XAxisId | 'paper'
  yref?: YAxisId | 'paper'
  /** Default 0. */
  x?: AxisInput
  y?: AxisInput
  /** The box the image fits in (default 0: not drawn). */
  sizex?: number
  sizey?: number
  /** Which side of the box `x` / `y` is. Defaults `'left'`, `'top'`. */
  xanchor?: 'left' | 'center' | 'right'
  yanchor?: 'top' | 'middle' | 'bottom'
  /** How the image fills its box: `'contain'` (default; whole, aspect kept, aligned to the anchors), `'fill'`
   *  (covers it, aspect kept, cropped), `'stretch'`. */
  sizing?: 'contain' | 'fill' | 'stretch'
  /** `'above'` (default): over the traces and axes. `'below'`: under the gridlines. */
  layer?: 'above' | 'below'
  opacity?: number
  visible?: boolean
  /** Not drawn: the app's own label, e.g. to find its images in the layout. */
  name?: string
}

/** One of `layout.annotations`: a text box, optionally with a plain line to the point it labels. */
export interface AnnotationLayout {
  /** `<br>` and `<b>` (other pseudo-HTML isn't supported). */
  text?: string
  /** On the axes (default), or `'paper'`: fractions of the plot area, from its left / bottom. */
  x?: AxisInput | null
  y?: AxisInput | null
  xref?: XAxisId | 'paper'
  yref?: YAxisId | 'paper'
  /** Which part of the box sits at the position. `'auto'`: the middle, or by thirds of the paper. */
  xanchor?: 'auto' | 'left' | 'center' | 'right'
  yanchor?: 'auto' | 'top' | 'middle' | 'bottom'
  /** Pixels right / up. */
  xshift?: number
  yshift?: number
  /** Line from the box to `(x, y)`. Default `true` (plotly's), which needs `arrowhead: 0`, or a fully transparent
   *  `arrowcolor` (nothing of the arrow shows, so its head can be any). */
  showarrow?: boolean
  /** Only `0`, no head (any value passes with a fully transparent `arrowcolor`). */
  arrowhead?: number
  /** Where the box is: pixels right / down of `(x, y)` (default `-10`, `-30`), or with `axref` the same as `xref` /
   *  `ayref` the same as `yref`, a position on the axis. */
  ax?: AxisInput
  ay?: AxisInput
  axref?: 'pixel' | XAxisId
  ayref?: 'pixel' | YAxisId
  arrowcolor?: string
  arrowwidth?: number
  /** Only affects autorange padding (there's no arrowhead to size). */
  arrowsize?: number
  /** Gap in pixels between the line and `(x, y)`. */
  standoff?: number
  align?: 'left' | 'center' | 'right'
  /** Degrees the text box turns, clockwise, about its center. A numeric string too, as plotly takes it (and
   *  `@types/plotly.js` types it). */
  textangle?: number | `${number}`
  font?: { size?: number, color?: string, family?: string }
  bgcolor?: string
  bordercolor?: string
  borderwidth?: number
  borderpad?: number
  opacity?: number
  visible?: boolean
  /** Shown in a label on hover. */
  hovertext?: string
  /** The `hovertext` label's colors and font, over `layout.hoverlabel`'s. */
  hoverlabel?: { bgcolor?: string, bordercolor?: string, font?: { size?: number, color?: string, family?: string } }
  /** Emit click / hover events (default: with `hovertext`). */
  captureevents?: boolean
  /** pltly's (plotly ignores it): with `layout.annotationoverlap: 'hide'`, which annotations stay when they
   *  overlap. Higher first; default 0, and ties go to the earlier annotation. `interestPriority` (`pltly/core`)
   *  ranks a series' points: the last, the max and min, the first, then peaks and troughs. */
  priority?: number
  /** Not drawn: the app's own label, which click / hover events pass back (`e.annotation.name`). */
  name?: string
}

export interface Layout {
  width?: number
  height?: number
  /** `pad`: only 0 (the axes sit on the plot area's edges). */
  margin?: { l?: number, r?: number, t?: number, b?: number, pad?: 0, autoexpand?: boolean }
  xaxis?: XAxisLayout
  /** Drawn when a trace, shape or annotation is on it: a panel of its own (its `domain`), as for tomat's marginal
   *  histograms beside a heatmap. */
  xaxis2?: XAxisLayout
  yaxis?: YAxisLayout
  /** Drawn when a trace, shape or annotation is on it. */
  yaxis2?: Y2AxisLayout
  paper_bgcolor?: string
  plot_bgcolor?: string
  font?: { family?: string, size?: number, color?: string }
  colorway?: string[]
  barmode?: 'group' | 'stack' | 'overlay' | 'relative'
  /** Scale the bars at each position to add up to 1 or 100 (not with `barmode: 'overlay'`). */
  barnorm?: '' | 'fraction' | 'percent'
  bargap?: number
  bargroupgap?: number
  /** One size for all bar labels. */
  uniformtext?: UniformText
  /** pltly's (plotly ignores it): `'scaled'` pads inside bar labels by at most a tenth of the bar's thickness,
   *  rather than plotly's 3px, so a label turned to fit a thin bar can fill most of its width. Default
   *  `'fixed'`. */
  bartextpad?: 'fixed' | 'scaled'
  /** pltly's (plotly ignores it): which way `textangle: 'auto'` turns an inside bar label that fits better turned:
   *  `90` (plotly's) reads top to bottom, `-90` bottom to top, like a y axis title. Default `90`. */
  barautoangle?: 90 | -90
  showlegend?: boolean
  legend?: LegendLayout
  /** Default `'closest'` (plotly's). `'y'` (rotated per-trace labels) is not supported. */
  hovermode?: 'x' | 'closest' | 'x unified' | 'y unified' | false
  /** Which panels a hover searches besides the one under the pointer: none (`'single'`), the axes overlaying its own
   *  (`'overlaying'`, the default), or in `x` modes every panel along `x` too (`'axis'`, for stacked panels). */
  hoversubplots?: 'single' | 'overlaying' | 'axis'
  /** Pixels (`-1`: unlimited). Default 20. */
  hoverdistance?: number
  /** Pixels (`-1`: unlimited). Default -1. */
  spikedistance?: number
  hoverlabel?: HoverLabel
  title?: string | TitleLayout
  shapes?: ShapeLayout[]
  images?: ImageLayout[]
  annotations?: AnnotationLayout[]
  /** pltly's (plotly ignores it, drawing them all): `'hide'` drops each annotation whose text (or box, with a
   *  background or border) overlaps one with a higher `priority`. Default `'show'`. */
  annotationoverlap?: 'show' | 'hide'
  /** pltly's: with `annotationoverlap: 'hide'`, bar labels take part too, all at this priority. An annotation that
   *  overlaps a label of higher priority gives way, and the reverse; labels give way to each other too (the later
   *  trace's stays, as it's drawn over the earlier's; in a trace, the earlier point's), and ties go to annotations.
   *  E.g. `-1` under annotations ranked by `interestPriority` (0 and up): stack totals above bars keep their place,
   *  and the neighbors' labels they cover go. Unset: bar labels neither hide nor hide anything. */
  bartextpriority?: number
  /** pltly's: with `bartextpriority`, a label that overlaps one kept shrinks first, down to this font size (px), and
   *  gives way only if it still overlaps. Unset: labels keep their size. */
  bartextminsize?: number
  /** pltly's: where bar labels draw. `'traces'` (plotly's): each right after its bar, so later bars, and `layer:
   *  'above'` shapes and images, can cover it. `'above'`: all of them over those shapes and images (each trace's
   *  faded and clipped as its bars are), under the legend, colorbars and annotations; e.g. value labels over a mean
   *  line, which `layer: 'below'` would hide under the bars. Default `'traces'`. */
  bartextlayer?: 'traces' | 'above'
  /** pltly's (plotly ignores it): lines at the means of grouped bars' values, by position (a month's over the years,
   *  each year a trace), over the bars and under bar labels with `bartextlayer: 'above'`, with no hover rows or
   *  legend items. Not with `barmode` `'stack'` / `'relative'`. */
  groupmeans?: GroupMeansLayout
  /** pltly's (plotly ignores it): each stack's total past its end, with `barmode` `'stack'` / `'relative'` (not on a
   *  log value axis), over the bar labels and under the legend and annotations. With `annotationoverlap: 'hide'`,
   *  totals hide and are hidden by priority (and bar labels, with `bartextpriority`). */
  stacktotals?: StackTotalsLayout
  /** What dragging the plot area does to the axes without `fixedrange` (`<SvgPlot>`'s `onRelayout` gets the new
   *  ranges): `'zoom'` (plotly's default) zooms to a box, `'pan'` pans; `'select'`, `'lasso'` and `false` do nothing.
   *  Touch drags scroll the page unless `touchDrag`. */
  dragmode?: 'pan' | 'zoom' | 'select' | 'lasso' | false
  /** `'event'` (plotly's default): a click on the plot area calls `onClick`. `'none'`: it doesn't. (No `'select'`.) */
  clickmode?: 'event' | 'none'
  /** A pan's ranges stay until this or an axis's `range` changes. */
  uirevision?: unknown
  /** @deprecated No effect in pltly: `<SvgPlot>` draws at `width` / `height`, else its container's size. */
  autosize?: boolean
  /** @deprecated No effect in pltly: it redraws whenever `data` or `layout` is a new object. */
  datarevision?: number | string
  /** @deprecated No effect in pltly: it redraws whenever `data` or `layout` is a new object. */
  revision?: number | string
}

type Check = true | readonly unknown[] | ((v: unknown) => boolean)
const IGNORED = 'ignored' as const
interface SpecNode { [key: string]: Check | typeof IGNORED | SpecNode }

const isNumber = (v: unknown) => typeof v === 'number' && isFinite(v)
const isNonNegNumber = (v: unknown) => isNumber(v) && (v as number) >= 0
const isString = (v: unknown) => typeof v === 'string'
const isScalar = (v: unknown) => v === null || v === undefined || typeof v === 'number' || typeof v === 'string' || v instanceof Date
const isAxisInput = (v: unknown) => isNumber(v) || isString(v) || v instanceof Date
const isDataArray = (v: unknown) => Array.isArray(v) && v.every(isScalar)
const isNumOrNumArray = (v: unknown) => isNumber(v) || (Array.isArray(v) && v.every(x => x === null || isNumber(x)))
const isStringOrStringArray = (v: unknown) => isString(v) || (Array.isArray(v) && v.every(isString))
const isFont = { size: isNonNegNumber, color: isString, family: isString }
const isAngle = (v: unknown) => isNumber(v)
/** A colorbar's `x` / `y` (plotly: -2 to 3, on the paper). */
const isPaperPosition = (v: unknown) => isNumber(v) && (v as number) >= -2 && (v as number) <= 3
/** plotly's `angle` coercion: a number, or a string that reads as one. */
const isAngleInput = (v: unknown) => isAngle(v) || (isString(v) && (v as string).trim() !== '' && isFinite(+(v as string)))
const HOVERCROSS_SHOWS = ['none', 'row', 'column', 'row+column', 'column+row']
const isHoverCrossShow = (v: unknown) => HOVERCROSS_SHOWS.includes(v as string)
const isObject = (v: unknown) => typeof v === 'object' && v !== null && !Array.isArray(v)
/** `HoverCrossStyle`'s keys' checks */
const HOVERCROSS_STYLE: Record<string, (v: unknown) => boolean> = {
  show: isHoverCrossShow,
  fade: v => v === false || isFraction(v),
  brighten: v => typeof v === 'boolean' || isFraction(v),
  widen: v => typeof v === 'boolean' || isNonNegNumber(v),
  outline: v => typeof v === 'boolean' || isNonNegNumber(v),
}
const HOVERINFO_FLAGS = ['x', 'y', 'z', 'text', 'name']
const isHoverinfo = (v: unknown) => isString(v) && (['all', 'none', 'skip'].includes(v as string) || (v as string).split('+').every(f => HOVERINFO_FLAGS.includes(f)))
/** Pseudo-HTML that renders: line breaks, bold, superscripts and subscripts, `<span style>` with the CSS
 *  `lineRuns` reads, and in hovertemplates `<extra>` (the secondary label). */
const HOVER_TAGS = /<(\/?)([a-z]+)[^>]*>/gi
const SPAN_CSS: Record<string, (v: string) => boolean> = {
  'font-size': v => /^\d+(\.\d+)?px$/.test(v),
  color: v => v !== '',
  'font-weight': v => /^(normal|bold|bolder|lighter|[1-9]00)$/.test(v),
  'font-family': v => v !== '',
}
/** A tag of `tags`; a `<span>`'s only attribute is a `style` of `SPAN_CSS` declarations. */
const isMarkup = (tags: RegExp) => (m: RegExpMatchArray) => {
  if (!tags.test(m[2])) return m[2].toLowerCase() === 'span' && (m[1] === '/' || isSpanOpen(m[0]))
  return true
}
const isSpanOpen = (tag: string) => {
  if (tag.replace(/style\s*=\s*("[^"]*"|'[^']*')/i, '').replace(/^<span|>$/gi, '').trim()) return false
  return Object.entries(spanStyle(tag)).every(([k, v]) => SPAN_CSS[k]?.(v))
}
const isHovertemplate = (v: unknown) => isString(v) && [...(v as string).matchAll(HOVER_TAGS)].every(isMarkup(/^(br|b|sup|sub|extra)$/i))
const isHovertemplates = (v: unknown) => isHovertemplate(v) || (Array.isArray(v) && v.every(t => t === null || t === undefined || isHovertemplate(t)))
const isHoverText = (v: unknown) => (isScalar(v) && (typeof v !== 'string' || isPlainHoverText(v))) || (Array.isArray(v) && v.every(x => isScalar(x) && (typeof x !== 'string' || isPlainHoverText(x))))
const isPlainHoverText = (v: string) => [...v.matchAll(HOVER_TAGS)].every(isMarkup(/^(br|b|sup|sub)$/i))
const oneOrEach = (check: (v: unknown) => boolean) => (v: unknown) => Array.isArray(v) ? v.every(check) : check(v)
const isFraction = (v: unknown) => isNumber(v) && (v as number) >= 0 && (v as number) <= 1
/** plotly's flaglist: any of the flags, each once, or `'none'`. */
const isScatterMode = (v: unknown) => v === 'none' || (isString(v) && (() => {
  const flags = (v as string).split('+')
  return new Set(flags).size === flags.length && flags.every(f => ['lines', 'markers', 'text'].includes(f))
})())
const isSpikemode = (v: unknown) => isString(v) && (v as string).split('+').every(f => ['toaxis', 'across', 'marker'].includes(f))
const DASHES = ['solid', 'dot', 'dash', 'longdash', 'dashdot', 'longdashdot']
const HOVERLABEL_SPEC = {
  bgcolor: isString,
  bordercolor: isString,
  font: isFont,
  namelength: (v: unknown) => Number.isInteger(v) && (v as number) >= -1,
  align: ['left', 'right', 'auto'],
}

/** Every trace type's, but `zorder` (which `scattergl` lacks). */
const TRACE_BASE: SpecNode = {
  type: true,
  name: IGNORED,
  visible: [true, false, 'legendonly'],
  x: isDataArray,
  y: isDataArray,
  showlegend: [true, false],
  legendgroup: isString,
  legendrank: isNumber,
  legendx: isAxisInput,
  opacity: isFraction,
  hoverinfo: isHoverinfo,
  hovertemplate: isHovertemplates,
  hovertext: isHoverText,
  hoverplacement: ['row', 'title'],
  hoverlabel: HOVERLABEL_SPEC,
  xhoverformat: isString,
  yhoverformat: isString,
  customdata: (v: unknown) => Array.isArray(v),
  xaxis: ['x', 'x2'],
  yaxis: ['y', 'y2'],
  meta: IGNORED,
  uid: IGNORED,
}

const TRACE_COMMON: SpecNode = { ...TRACE_BASE, zorder: (v: unknown) => Number.isInteger(v) }

const SCATTER_TEXT_POSITIONS = ['top', 'middle', 'bottom'].flatMap(v => ['left', 'center', 'right'].map(h => `${v} ${h}`))

const SCATTER_LINE_SPEC: SpecNode = { color: isString, width: isNonNegNumber, dash: DASHES, shape: ['linear', 'hv', 'vh', 'hvh', 'vhv'] }

const SCATTER_MARKER_SPEC: SpecNode = {
  color: isString,
  size: (v: unknown) => isNonNegNumber(v) || (Array.isArray(v) && v.every(s => s === null || isNumber(s))),
  sizemode: ['diameter', 'area'],
  sizeref: (v: unknown) => isNumber(v) && (v as number) > 0,
  sizemin: isNonNegNumber,
  opacity: isFraction,
  symbol: MARKER_SYMBOLS,
  line: { color: isString, width: isNonNegNumber },
}

export const LINE_SEGMENT_SPEC: SpecNode = { x: isAxisInput, color: isString, dash: DASHES, width: isNonNegNumber }

export const SCATTER_SPEC: SpecNode = {
  ...TRACE_COMMON,
  type: ['scatter'],
  mode: isScatterMode,
  // (each segment is checked against `LINE_SEGMENT_SPEC`, in `validate`)
  line: { ...SCATTER_LINE_SPEC, segments: (v: unknown) => Array.isArray(v) },
  marker: SCATTER_MARKER_SPEC,
  connectgaps: [true, false],
  text: isHoverText,
  texttemplate: (v: unknown) => isString(v) && isPlainHoverText(v as string),
  textposition: oneOrEach(v => SCATTER_TEXT_POSITIONS.includes(v as string)),
  textfont: { size: isNumOrNumArray, color: isStringOrStringArray, family: isString, shadow: isStringOrStringArray },
  cliponaxis: [true, false],
  fill: ['none', 'tozeroy', 'tozerox', 'tonexty', 'tonextx', 'toself', 'tonext'],
  fillcolor: isString,
  hoveron: ['points', 'fills', 'points+fills', 'fills+points'],
  stackgroup: isString,
  groupnorm: ['', 'fraction', 'percent'],
  stackgaps: ['infer zero', 'interpolate'],
  orientation: ['v'],
}

export const SCATTERGL_SPEC: SpecNode = {
  ...TRACE_BASE,
  type: ['scattergl'],
  mode: ['none', 'lines', 'markers', 'lines+markers', 'markers+lines'],
  line: SCATTER_LINE_SPEC,
  marker: SCATTER_MARKER_SPEC,
  connectgaps: [true, false],
  text: isHoverText,
}

const BAR_TEXT_SPEC: SpecNode = {
  text: isHoverText,
  texttemplate: (v: unknown) => isString(v) && isPlainHoverText(v as string),
  textposition: ['inside', 'outside', 'auto', 'none'],
  textfont: { size: isNumOrNumArray, color: isStringOrStringArray, family: isString, shadow: isStringOrStringArray },
  textangle: (v: unknown) => v === 'auto' || isAngle(v),
  constraintext: ['inside', 'outside', 'both', 'none'],
  constraintextto: ['bar', 'position'],
  insidetextanchor: ['end', 'middle', 'start'],
  cliponaxis: [true, false],
}

const BAR_MARKER_SPEC: SpecNode = {
  color: isStringOrStringArray,
  opacity: oneOrEach(v => v === null || isFraction(v)),
  line: { color: isString, width: isNonNegNumber },
  pattern: {
    shape: oneOrEach(v => ['', '/', '\\', 'x', '-', '|', '+', '.'].includes(v as string)),
    size: oneOrEach(isNonNegNumber),
    solidity: oneOrEach(isFraction),
    fillmode: ['replace', 'overlay'],
    fgcolor: isStringOrStringArray,
    bgcolor: isStringOrStringArray,
    fgopacity: isFraction,
  },
}

export const BAR_SPEC: SpecNode = {
  ...TRACE_COMMON,
  type: ['bar'],
  orientation: ['v', 'h'],
  width: isNumOrNumArray,
  offset: isNumOrNumArray,
  base: (v: unknown) => isScalar(v) || isDataArray(v),
  offsetgroup: isString,
  alignmentgroup: isString,
  marker: BAR_MARKER_SPEC,
  groupmean: [true, false],
  ...BAR_TEXT_SPEC,
}

const HISTOGRAM_BINS_SPEC: SpecNode = { start: isNumber, end: isNumber, size: (v: unknown) => isNumber(v) && (v as number) > 0 }

export const HISTOGRAM_SPEC: SpecNode = {
  ...TRACE_COMMON,
  type: ['histogram'],
  orientation: ['v', 'h'],
  histfunc: ['count', 'sum', 'avg', 'min', 'max'],
  histnorm: ['', 'percent', 'probability', 'density', 'probability density'],
  cumulative: { enabled: [true, false], direction: ['increasing', 'decreasing'], currentbin: ['include', 'exclude', 'half'] },
  xbins: HISTOGRAM_BINS_SPEC,
  ybins: HISTOGRAM_BINS_SPEC,
  nbinsx: (v: unknown) => Number.isInteger(v) && (v as number) >= 0,
  nbinsy: (v: unknown) => Number.isInteger(v) && (v as number) >= 0,
  bingroup: isString,
  offsetgroup: isString,
  alignmentgroup: isString,
  marker: BAR_MARKER_SPEC,
  ...BAR_TEXT_SPEC,
}

const isGrid = (v: unknown) => Array.isArray(v) && v.every(isDataArray)

const COLORBAR_SPEC: SpecNode = {
  highlight: ['near', 'above', 'below', false],
  highlightband: isFraction,
  orientation: ['v', 'h'],
  thickness: isNonNegNumber,
  thicknessmode: ['pixels', 'fraction'],
  len: isNonNegNumber,
  lenmode: ['fraction', 'pixels'],
  xref: ['paper', 'container'],
  yref: ['paper', 'container'],
  x: isPaperPosition,
  y: isPaperPosition,
  xanchor: ['left', 'center', 'right'],
  yanchor: ['top', 'middle', 'bottom'],
  xpad: isNonNegNumber,
  ypad: isNonNegNumber,
  outlinewidth: isNonNegNumber,
  outlinecolor: isString,
  borderwidth: isNonNegNumber,
  bordercolor: isString,
  bgcolor: isString,
  title: { text: isString, font: isFont, side: ['top', 'bottom', 'right'] },
  tickmode: ['auto', 'linear', 'array'],
  nticks: isNonNegNumber,
  dtick: (v: unknown) => isNumber(v) || isString(v),
  tick0: isNumber,
  tickvals: (v: unknown) => Array.isArray(v) && v.every(isNumber),
  ticktext: (v: unknown) => Array.isArray(v) && v.every(isString),
  tickformat: isString,
  exponentformat: ['B', 'SI', 'e', 'E', 'power', 'none'],
  separatethousands: [true, false],
  minexponent: isNonNegNumber,
  tickprefix: isString,
  ticksuffix: isString,
  showtickprefix: ['all', 'first', 'last', 'none'],
  showticksuffix: ['all', 'first', 'last', 'none'],
  tickfont: isFont,
  tickangle: (v: unknown) => v === 'auto' || isAngle(v),
  ticks: ['', 'outside', 'inside'],
  ticklen: isNonNegNumber,
  tickwidth: isNonNegNumber,
  tickcolor: isString,
  showticklabels: [true, false],
}

export const HEATMAP_SPEC: SpecNode = {
  ...TRACE_COMMON,
  type: ['heatmap'],
  z: isGrid,
  x0: isAxisInput,
  dx: isNumber,
  y0: isAxisInput,
  dy: isNumber,
  transpose: [true, false],
  zmin: isNumber,
  zmax: isNumber,
  zauto: [true, false],
  zmid: isNumber,
  colorscale: (v: unknown) => isColorScale(v),
  reversescale: [true, false],
  showscale: [true, false],
  colorbar: COLORBAR_SPEC,
  zsmooth: [false, 'fast'],
  xgap: isNonNegNumber,
  ygap: isNonNegNumber,
  hoverongaps: [true, false],
  hovercross: (v: unknown) => isHoverCrossShow(v) || (isObject(v) && Object.entries(v as object).every(([k, x]) => HOVERCROSS_STYLE[k]?.(x))),
  text: isGrid,
  hovertext: isGrid,
  zhoverformat: isString,
  showlegend: [false],
}

const AXIS_SPEC: SpecNode = {
  visible: [true, false],
  type: ['linear', 'log', 'date', 'category'],
  categoryorder: ['trace'],
  tickangle: (v: unknown) => v === 'auto' || isAngle(v),
  autotickangles: (v: unknown) => Array.isArray(v) && v.length > 0 && v.every(isAngle),
  // (plotly takes any values: one that isn't two finite ones autoranges, `scene.ts#isValidRange`. A single `null` is
  // its partial autorange)
  range: (v: unknown) => Array.isArray(v) && v.length === 2 && v.every(x => x === null || isAxisInput(x) || typeof x === 'number'),
  autorange: [true, false, 'min', 'max'],
  minallowed: (v: unknown) => isAxisInput(v) || typeof v === 'number',
  maxallowed: (v: unknown) => isAxisInput(v) || typeof v === 'number',
  rangemode: ['normal', 'tozero', 'nonnegative'],
  tickmode: ['auto', 'linear', 'array', 'sync'],
  nticks: isNonNegNumber,
  dtick: (v: unknown) => isNumber(v) || isString(v),
  tick0: isAxisInput,
  tickformat: isString,
  tickvals: isDataArray,
  ticktext: (v: unknown) => Array.isArray(v) && v.every(isString),
  exponentformat: ['B', 'SI', 'e', 'E', 'power', 'none'],
  separatethousands: [true, false],
  minexponent: isNonNegNumber,
  tickprefix: isString,
  ticksuffix: isString,
  showtickprefix: ['all', 'first', 'last', 'none'],
  showticksuffix: ['all', 'first', 'last', 'none'],
  showgrid: [true, false],
  gridcolor: isString,
  gridwidth: isNonNegNumber,
  griddash: DASHES,
  zeroline: [true, false],
  zerolinecolor: isString,
  zerolinewidth: isNonNegNumber,
  showline: [true, false],
  linecolor: isString,
  linewidth: isNonNegNumber,
  ticks: ['outside', ''],
  ticklen: isNonNegNumber,
  tickwidth: isNonNegNumber,
  tickcolor: isString,
  tickfont: isFont,
  showticklabels: [true, false],
  title: { text: isString, font: isFont, standoff: isNonNegNumber },
  color: isString,
  fixedrange: [true, false],
  hoverformat: isString,
  unifiedhovertitle: { text: isString },
  showspikes: [true, false],
  spikemode: isSpikemode,
  spikethickness: isNonNegNumber,
  spikecolor: isString,
  spikedash: DASHES,
  spikesnap: ['data', 'cursor', 'hovered data'],
  automargin: [true, false],
  uirevision: IGNORED,
  minor: {
    tickmode: ['auto', 'linear', 'array'],
    nticks: isNonNegNumber,
    dtick: (v: unknown) => isNumber(v) || isString(v),
    tick0: isAxisInput,
    tickvals: isDataArray,
    ticks: ['outside', ''],
    ticklen: isNonNegNumber,
    tickwidth: isNonNegNumber,
    tickcolor: isString,
    showgrid: [true, false],
    gridcolor: isString,
    gridwidth: isNonNegNumber,
    griddash: DASHES,
  },
}
const isDomain = (v: unknown) => Array.isArray(v) && v.length === 2 && v.every(isFraction) && v[0] < v[1]
const isAxisId = (v: unknown) => ['x', 'x2', 'y', 'y2'].includes(v as string)
const CONSTRAINT_SPEC: SpecNode = { scaleanchor: (v: unknown) => v === false || isAxisId(v), scaleratio: (v: unknown) => isNumber(v) && (v as number) > 0, constrain: ['range'] }
const X_AXIS_SPEC: SpecNode = { ...AXIS_SPEC, ...CONSTRAINT_SPEC, side: ['bottom'], anchor: ['y', 'y2'], domain: isDomain, constraintoward: ['left', 'center', 'right'] }
const Y_AXIS_BASE_SPEC: SpecNode = { ...AXIS_SPEC, ...CONSTRAINT_SPEC, side: ['left', 'right'], anchor: ['x', 'x2'], domain: isDomain, constraintoward: ['bottom', 'middle', 'top'] }
const Y_AXIS_SPEC: SpecNode = { ...Y_AXIS_BASE_SPEC, overlaying: [false] }
const Y2_AXIS_SPEC: SpecNode = { ...Y_AXIS_BASE_SPEC, overlaying: ['y', false], syncround: [true, false] }

const TITLE_SPEC: SpecNode = {
  text: (v: unknown) => isString(v) && isPlainHoverText(v as string),
  font: isFont,
  x: isNumber,
  y: (v: unknown) => v === 'auto' || isNumber(v),
  xanchor: ['auto', 'left', 'center', 'right'],
  yanchor: ['auto', 'top', 'middle', 'bottom'],
  xref: ['container', 'paper'],
  yref: ['container', 'paper'],
  pad: { t: isNumber, r: isNumber, b: isNumber, l: isNumber },
  automargin: [false],
}

/** pltly's floor for `legend.itemwidth` (plotly's is 30). */
export const MIN_LEGEND_ITEM_WIDTH = 8

/** Legend titles, `itemgap`, `valign`, `indentation` and `itemsizing` are not modeled. Legend clicks are pltly's
 *  (hover / pin / solo, or toggle): `itemclick` takes plotly's `'toggleothers'` (pin), `'toggle'` or `false`, and
 *  `swatch` / `label` set each target's apart. */
const LEGEND_SPEC: SpecNode = {
  orientation: ['v', 'h'],
  x: isNumber,
  y: isNumber,
  xanchor: ['auto', 'left', 'center', 'right'],
  yanchor: ['auto', 'top', 'middle', 'bottom'],
  xref: ['paper', 'container'],
  yref: ['paper', 'container'],
  traceorder: ['normal', 'reversed', 'grouped', 'reversed+grouped', 'grouped+reversed'],
  tracegroupgap: isNonNegNumber,
  entrywidth: isNonNegNumber,
  entrywidthmode: ['pixels', 'fraction'],
  itemwidth: (v: unknown) => isNumber(v) && (v as number) >= MIN_LEGEND_ITEM_WIDTH,
  itemtextgap: isNonNegNumber,
  rows: ['balanced', 'fill'],
  font: isFont,
  bgcolor: isString,
  bordercolor: isString,
  borderwidth: isNonNegNumber,
  maxheight: isNonNegNumber,
  overflow: ['scroll', 'shrink'],
  scrollstart: ['start', 'end'],
  visible: [true, false],
  itemclick: ['toggleothers', 'toggle', false],
  swatch: { click: ['pin', 'toggle', false], hover: ['trace', 'group', false], tip: isString },
  label: { click: ['pin', 'toggle', false], hover: ['trace', 'group', false], tip: isString },
  showall: [true, false],
  placement: ['box', 'x'],
  poles: ['straight', 'bent'],
  minlanes: (v: unknown) => Number.isInteger(v) && (v as number) >= 0,
  itemdoubleclick: [false],
  groupclick: IGNORED,
  uirevision: IGNORED,
}

const isCoordinate = (v: unknown) => v === null || isAxisInput(v)

const SHAPE_SPEC: SpecNode = {
  type: ['line', 'rect', 'path'],
  xref: ['x', 'x2', 'paper'],
  yref: ['y', 'y2', 'paper'],
  x0: isCoordinate,
  x1: isCoordinate,
  y0: isCoordinate,
  y1: isCoordinate,
  path: isString,
  xsizemode: ['scaled', 'pixel'],
  ysizemode: ['scaled', 'pixel'],
  xanchor: isCoordinate,
  yanchor: isCoordinate,
  layer: ['above', 'below'],
  opacity: isFraction,
  fillcolor: isString,
  line: { color: isString, width: isNonNegNumber, dash: DASHES },
  visible: [true, false, 'legendonly'],
  name: isString,
  showlegend: [true, false],
  legendgroup: isString,
  legendrank: isNumber,
  legendx: isAxisInput,
  editable: [false],
}

const IMAGE_SPEC: SpecNode = {
  source: isString,
  xref: ['x', 'x2', 'paper'],
  yref: ['y', 'y2', 'paper'],
  x: isCoordinate,
  y: isCoordinate,
  sizex: isNonNegNumber,
  sizey: isNonNegNumber,
  xanchor: ['left', 'center', 'right'],
  yanchor: ['top', 'middle', 'bottom'],
  sizing: ['contain', 'fill', 'stretch'],
  layer: ['above', 'below'],
  opacity: isFraction,
  visible: [true, false],
  name: isString,
}

const ANNOTATION_SPEC: SpecNode = {
  text: (v: unknown) => isString(v) && isPlainHoverText(v as string),
  x: isCoordinate,
  y: isCoordinate,
  xref: ['x', 'x2', 'paper'],
  yref: ['y', 'y2', 'paper'],
  xanchor: ['auto', 'left', 'center', 'right'],
  yanchor: ['auto', 'top', 'middle', 'bottom'],
  xshift: isNumber,
  yshift: isNumber,
  showarrow: [true, false],
  // checked in `validate`, as far as it draws an arrow
  arrowhead: true,
  ax: isAxisInput,
  ay: isAxisInput,
  axref: ['pixel', 'x', 'x2'],
  ayref: ['pixel', 'y', 'y2'],
  arrowcolor: isString,
  arrowwidth: isNonNegNumber,
  arrowsize: isNonNegNumber,
  standoff: isNonNegNumber,
  align: ['left', 'center', 'right'],
  textangle: isAngleInput,
  font: isFont,
  bgcolor: isString,
  bordercolor: isString,
  borderwidth: isNonNegNumber,
  borderpad: isNonNegNumber,
  opacity: isFraction,
  visible: [true, false],
  hovertext: (v: unknown) => isString(v) && isPlainHoverText(v as string),
  hoverlabel: { bgcolor: isString, bordercolor: isString, font: isFont },
  captureevents: [true, false],
  priority: isNumber,
  name: isString,
}

export const LAYOUT_SPEC: SpecNode = {
  width: isNonNegNumber,
  height: isNonNegNumber,
  autosize: IGNORED,
  margin: { l: isNonNegNumber, r: isNonNegNumber, t: isNonNegNumber, b: isNonNegNumber, pad: [0], autoexpand: [true, false] },
  xaxis: X_AXIS_SPEC,
  xaxis2: X_AXIS_SPEC,
  yaxis: Y_AXIS_SPEC,
  yaxis2: Y2_AXIS_SPEC,
  paper_bgcolor: isString,
  plot_bgcolor: isString,
  font: isFont,
  colorway: (v: unknown) => Array.isArray(v) && v.length > 0 && v.every(isString),
  barmode: ['group', 'stack', 'overlay', 'relative'],
  barnorm: ['', 'fraction', 'percent'],
  bargap: isFraction,
  bargroupgap: isFraction,
  uniformtext: { mode: [false, 'hide', 'show'], minsize: isNonNegNumber, scope: ['plot', 'trace', 'label'] },
  bartextpad: ['fixed', 'scaled'],
  barautoangle: [90, -90],
  showlegend: [true, false],
  legend: LEGEND_SPEC,
  hovermode: ['x', 'closest', 'x unified', 'y unified', false],
  hoversubplots: ['single', 'overlaying', 'axis'],
  hoverlabel: HOVERLABEL_SPEC,
  hoverdistance: (v: unknown) => Number.isInteger(v) && (v as number) >= -1,
  spikedistance: (v: unknown) => Number.isInteger(v) && (v as number) >= -1,
  title: TITLE_SPEC,
  // items are checked one by one in `validate`
  shapes: (v: unknown) => Array.isArray(v),
  images: (v: unknown) => Array.isArray(v),
  annotations: (v: unknown) => Array.isArray(v),
  annotationoverlap: ['show', 'hide'],
  bartextpriority: isNumber,
  bartextminsize: isNonNegNumber,
  bartextlayer: ['traces', 'above'],
  groupmeans: {
    visible: [true, false],
    window: (v: unknown) => Number.isInteger(v) && (v as number) >= 1,
    line: { color: isString, width: isNonNegNumber, dash: DASHES, opacity: isFraction },
    underlay: { color: isString, width: isNonNegNumber, opacity: isFraction },
    hovertemplate: isString,
  },
  stacktotals: {
    visible: [true, false],
    texttemplate: isString,
    text: (v: unknown) => Array.isArray(v) && v.every(x => x === null || isString(x)),
    font: { ...isFont, color: (v: unknown) => isString(v) || (Array.isArray(v) && v.every(x => x === null || isString(x))) },
    pad: isNonNegNumber,
    priority: (v: unknown) => v === 'interest' || (Array.isArray(v) && v.every(isNumber)),
    soletext: ['hide', 'show'],
  },
  dragmode: ['pan', 'zoom', 'select', 'lasso', false],
  clickmode: ['event', 'none'],
  uirevision: IGNORED,
  datarevision: IGNORED,
  revision: IGNORED,
}

/** Special-cased values: the path is supported, but not with this value/shape. */
function describe(v: unknown): string {
  const s = JSON.stringify(v)
  return s === undefined ? String(v) : s.length > 40 ? s.slice(0, 37) + '...' : s
}

export type Report = (attribute: string, detail?: string) => void

function walk(obj: Record<string, unknown>, spec: SpecNode, path: string, report: Report): void {
  for (const [key, value] of Object.entries(obj)) {
    if (value === undefined) continue
    const attr = `${path}.${key}`
    const node = spec[key]
    if (node === undefined) {
      report(attr)
    } else if (node === IGNORED) {
      continue
    } else if (node === true) {
      continue
    } else if (Array.isArray(node)) {
      if (!node.includes(value)) report(attr, `value ${describe(value)}`)
    } else if (typeof node === 'function') {
      if (!node(value)) report(attr, `value ${describe(value)}`)
    } else if (typeof value === 'string' && key === 'title') {
      // plotly accepts a bare string title (legacy shorthand for `title.text`)
      continue
    } else if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      walk(value as Record<string, unknown>, node as SpecNode, attr, report)
    } else {
      report(attr, `value ${describe(value)}`)
    }
  }
}

/** The axes something is on (plotly draws no others): a trace (a hidden one counts), a shape or an annotation; `x`
 *  and `y` when nothing is on either of a letter. */
export function usedAxes(data: readonly Trace[], layout: Layout): Set<AxisId> {
  const used = new Set<AxisId>(data.flatMap(t => [xAxisIdOf(t), yAxisIdOf(t)]))
  for (const { xref, yref } of [...layout.shapes ?? [], ...layout.annotations ?? []]) {
    if (xref && xref !== 'paper') used.add(xref)
    if (yref && yref !== 'paper') used.add(yref)
  }
  if (!used.has('x') && !used.has('x2')) used.add('x')
  if (!used.has('y') && !used.has('y2')) used.add('y')
  return used
}

/** A shape's or annotation's `xref` when not given: the first x axis in use. */
export const defaultXRef = (used: ReadonlySet<AxisId>): XAxisId => used.has('x') ? 'x' : 'x2'
/** A shape's or annotation's `yref` when not given: the first y axis in use. */
export const defaultYRef = (used: ReadonlySet<AxisId>): YAxisId => used.has('y') ? 'y' : 'y2'

/** Every axis id, in plotly's order. */
export const AXIS_IDS = ['x', 'x2', 'y', 'y2'] as const satisfies readonly AxisId[]

/** An axis's letter: which way it runs. */
export const letterOf = (id: AxisId) => id.charAt(0) as 'x' | 'y'

/**
 * Check `data` + `layout` against the supported subset. Reports each unsupported attribute via
 * `report` (default: throw `UnsupportedFeatureError`).
 */
export function validate(
  data: readonly Trace[],
  layout: Layout,
  report: Report = (attr, detail) => { throw new UnsupportedFeatureError(attr, detail) },
): void {
  data.forEach(trace => {
    const type = trace.type ?? 'scatter'
    if (type === 'scatter') {
      walk(trace as Record<string, unknown>, SCATTER_SPEC, 'scatter', report)
      const { line, stackgroup } = trace as ScatterTrace
      if (line?.segments?.length && stackgroup) report('scatter.line.segments', 'with `stackgroup`')
      line?.segments?.forEach((s, i) => {
        walk(s as unknown as Record<string, unknown>, LINE_SEGMENT_SPEC, `scatter.line.segments[${i}]`, report)
        if (s.x === undefined) report(`scatter.line.segments[${i}].x`, 'required')
      })
    }
    else if (type === 'bar') walk(trace as Record<string, unknown>, BAR_SPEC, 'bar', report)
    else if (type === 'scattergl') walk(trace as Record<string, unknown>, SCATTERGL_SPEC, 'scattergl', report)
    else if (type === 'histogram') walk(trace as Record<string, unknown>, HISTOGRAM_SPEC, 'histogram', report)
    else if (type === 'heatmap') walk(trace as Record<string, unknown>, HEATMAP_SPEC, 'heatmap', report)
    else report(`${type}`, 'trace type')
  })
  walk(layout as Record<string, unknown>, LAYOUT_SPEC, 'layout', report)
  const used = usedAxes(data, layout)
  layout.shapes?.forEach((s, i) => walk(s as Record<string, unknown>, SHAPE_SPEC, `layout.shapes[${i}]`, report))
  layout.images?.forEach((img, i) => walk(img as Record<string, unknown>, IMAGE_SPEC, `layout.images[${i}]`, report))
  layout.annotations?.forEach((a, i) => {
    const path = `layout.annotations[${i}]`
    walk(a as Record<string, unknown>, ANNOTATION_SPEC, path, report)
    if (a.visible === false || a.showarrow === false) return
    // (plotly draws the arrow at its color's opacity, so a transparent one hides any head)
    const unseen = a.arrowcolor !== undefined && parseColor(a.arrowcolor)?.a === 0
    if (a.arrowhead !== 0 && !unseen) report(`${path}.arrowhead`, `${a.arrowhead === undefined ? 'default 1' : `value ${describe(a.arrowhead)}`}; only 0, a plain line, \`showarrow: false\`, or a transparent \`arrowcolor\``)
    if (a.axref !== undefined && a.axref !== 'pixel' && a.axref !== (a.xref ?? defaultXRef(used))) report(`${path}.axref`, 'differs from xref')
    if (a.ayref !== undefined && a.ayref !== 'pixel' && a.ayref !== (a.yref ?? defaultYRef(used))) report(`${path}.ayref`, 'differs from yref')
  })
}
