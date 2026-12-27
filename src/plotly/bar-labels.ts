/** Value labels for bars side by side, by `LabelCoverage`: none, each x's highest (with its series' name), or all. */
import { fmtNum } from '../core/fmt'
import type { LabelCoverage } from '../core/plot-modes'
import { LABEL_FONT, labelPx, TEXTPAD } from './label-fit'

const { ceil, max } = Math

/** A line's px, per px of font (plotly's line spacing). */
const LINE_SPACING = 1.3

/** One series' values, over the plot's x values; `null` where it has none. */
export interface BarLabelSeries {
  name: string
  values: readonly (number | null)[]
}

export interface BarLabelsOpts {
  /** A value's text. Default: `fmtNum` (e.g. `1.2k`). */
  format?: (value: number) => string
  /** `highs`: the label over an x's highest bar, from its value's text and its series' name. Default:
   *  `` `${text}<br>${name}` ``. */
  highText?: (text: string, name: string) => string
  /** `highs`' font px (default 11). */
  highSize?: number
  /** `all`'s font px (default 9). */
  allSize?: number
  /** `all`: labels that overlap shrink, down to this font px, before they give way (`layout.bartextminsize`).
   *  Default: they keep their size. */
  minSize?: number
  /** The labels' `textfont.shadow`: `'auto'` (a halo in the color contrasting theirs), a CSS `text-shadow`, or
   *  `'none'`. Default: `'auto'` for `all`, whose labels cross other bars and lines; none for `highs`. */
  shadow?: string
}

/** What a bar trace takes from `barLabels`: its labels, and where they go. */
export interface BarLabelProps {
  text?: string[]
  textposition: 'outside'
  textangle: 0 | -90
  /** (wider than its bar) */
  constraintext: 'none'
  /** (above the plot area, over the highest bars) */
  cliponaxis: false
  textfont: { size: number, shadow?: string }
}

export interface BarLabels {
  /** By series: spread into each one's bar trace. */
  traces: BarLabelProps[]
  /** Spread into the layout, for the SVG backend (plotly ignores these keys): labels draw over `layer: 'above'`
   *  shapes, e.g. a mean line, and over neighboring bars (`bartextlayer: 'above'`). For `all`, labels that overlap
   *  give way, the later series' staying (`annotationoverlap: 'hide'`, `bartextpriority`; plotly draws them all), and
   *  the plot's annotations give way to each other too, by `priority`. */
  layout: { bartextlayer: 'above', annotationoverlap?: 'hide', bartextpriority?: number, bartextminsize?: number }
  /** Px the labels stand over the highest bar: add it to `margin.t`, for them to draw in. */
  room: number
}

/**
 * Bars' value labels, for bars side by side (`barmode: 'group'`), by coverage:
 * - `none`: no text. The traces still say where labels would go (as `highs`'), for any an app adds, e.g. the hovered
 *   series'.
 * - `highs`: over each x's highest bar (ties: the later series'), its value and series' name, across its bar and
 *   wider than it. One label per x, so it works at any density.
 * - `all`: every bar's value (not zeros), turned to read bottom to top over its bar, with a halo (`shadow`). Where
 *   labels overlap, the earlier series' give way (or shrink first, with `minSize`), on the SVG backend.
 */
export function barLabels(series: readonly BarLabelSeries[], coverage: LabelCoverage, {
  format = fmtNum, highText = (text, name) => `${text}<br>${name}`, highSize = LABEL_FONT, allSize = 9, minSize,
  shadow = coverage === 'all' ? 'auto' : undefined,
}: BarLabelsOpts = {}): BarLabels {
  const place = (textangle: 0 | -90, size: number) =>
    ({ textposition: 'outside', textangle, constraintext: 'none', cliponaxis: false, textfont: { size, ...shadow && shadow !== 'none' && { shadow } } } as const)
  const layer = { bartextlayer: 'above' } as const
  if (coverage === 'none') return { traces: series.map(() => place(0, highSize)), layout: layer, room: 0 }
  if (coverage === 'highs') {
    const n = max(0, ...series.map(s => s.values.length))
    // each x's highest series (ties: the later); `-1` where none is above 0
    const highest = Array.from({ length: n }, (_, i) => series.reduce((best, s, k) => {
      const v = s.values[i] ?? 0
      return v > 0 && (best < 0 || v >= (series[best].values[i] ?? 0)) ? k : best
    }, -1))
    const texts = series.map(({ name, values }, k) => highest.map((h, i) => h === k ? highText(format(values[i]!), name) : ''))
    const lines = max(0, ...texts.flat().filter(Boolean).map(t => t.split(/<br\s*\/?>/i).length))
    return {
      traces: texts.map(text => ({ ...place(0, highSize), text })),
      layout: layer,
      room: lines ? ceil(lines * LINE_SPACING * highSize + TEXTPAD) : 0,
    }
  }
  const texts = series.map(({ values }) => values.map(v => v ? format(v) : ''))
  const widest = max(0, ...texts.flat().map(labelPx))
  return {
    traces: texts.map(text => ({ ...place(-90, allSize), text })),
    layout: { ...layer, annotationoverlap: 'hide', bartextpriority: 0, ...minSize !== undefined && { bartextminsize: minSize } },
    room: widest ? ceil(widest * allSize / LABEL_FONT + TEXTPAD) : 0,
  }
}
