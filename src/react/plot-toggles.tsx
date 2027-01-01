/** The plot kit's toggles, as options for a row of buttons with exactly one on, in the shape `tk-toggle`'s `Toggle`
 *  takes (`{ value, label, icon?, tip?, disabled? }`): an app renders them with its own `Toggle`, so pltly needn't
 *  depend on tk. Text and tips are hbt's. A toggle keeps its options: one that doesn't apply is disabled, with a tip
 *  saying why, so the row keeps its width and the buttons don't move under the pointer (`specs/done/plot-kit.md`). */
import type { ReactNode } from 'react'
import { meanWindow, type MeanMode } from '../core/means'
import type { IconColors } from '../core/series-icons'
import type { LabelCoverage, LabelCoverageOff, LabelCoverageOption, LabelMode, LabelOff, LabelOption, LegendMode, PlotMode, ValueMode } from '../core/plot-modes'
import { LabelIcon, SeriesIcon } from './SeriesIcon'

export interface ToggleOption<V extends string> {
  value: V
  /** Its name: shown as text, or naming its icon for screen readers. */
  label: string
  icon?: ReactNode
  tip?: string
  disabled?: boolean
}

export const MODE_TEXT: Record<PlotMode, string> = { stack: 'Stacked', group: 'Grouped', lines: 'Lines' }
export const MODE_TIPS: Record<PlotMode, string> = { stack: 'Stacked bars', group: 'Grouped bars', lines: 'Lines' }

/** Stacked / grouped bars or lines: an icon each, for the modes a view allows. */
export function modeToggleOptions(modes: readonly PlotMode[]): ToggleOption<PlotMode>[] {
  return modes.map(m => ({ value: m, label: MODE_TEXT[m], icon: <SeriesIcon mode={m} show="all" />, tip: MODE_TIPS[m] }))
}

/** Counts or percents; `pctOf` names what percents are of, for the tip ("each year's total"). */
export function valueToggleOptions({ pctOf, pctLabel = '%' }: { pctOf: string, pctLabel?: string }): ToggleOption<ValueMode>[] {
  return [
    { value: 'n', label: '#', tip: 'Counts' },
    { value: 'pct', label: pctLabel, tip: `Percent of ${pctOf}` },
  ]
}

export const LABEL_TEXT: Record<LabelMode, string> = { off: 'No labels', in: 'Inside', out: 'Above' }
export const LABEL_TIPS: Record<LabelMode, string> = {
  off: 'No value labels',
  in: 'Values inside bars (where they fit)',
  out: 'Values above bars (stacked: each total)',
}
/** Why a label option is off. */
export const LABEL_OFF: Record<LabelOff, string> = {
  lines: 'lines have no value labels',
  total: 'every stack is 100%',
  narrow: 'the bars are too narrow here',
}

/** Value labels: none, inside, above, from `seriesTraces(…).labelOptions` (or `labelOptions`): all three, those the
 *  plot can't draw disabled, their tips saying why. */
export function labelToggleOptions(options: readonly LabelOption[]): ToggleOption<LabelMode>[] {
  return options.map(({ mode, off }) => ({
    value: mode,
    label: LABEL_TEXT[mode],
    icon: <LabelIcon mode={mode} />,
    tip: off ? `${LABEL_TIPS[mode]}: ${LABEL_OFF[off]}` : LABEL_TIPS[mode],
    ...off && { disabled: true },
  }))
}

export const LABEL_COVERAGE_TEXT: Record<LabelCoverage, string> = { none: 'None', highs: 'Highs', all: 'All' }
export const LABEL_COVERAGE_TIPS: Record<LabelCoverage, string> = {
  none: 'No value labels',
  highs: "Each x's highest bar: its value, and which series",
  all: "Every bar's value, where it fits",
}
/** Why a label coverage option is off. */
export const LABEL_COVERAGE_OFF: Record<LabelCoverageOff, string> = {
  lines: 'lines have no value labels',
  stack: "a stack's bars don't stand side by side",
}

/** Which bars get value labels: none, highs, all, from `labelCoverageOptions`: all three, those the plot can't draw
 *  disabled, their tips saying why. */
export function labelCoverageToggleOptions(options: readonly LabelCoverageOption[]): ToggleOption<LabelCoverage>[] {
  return options.map(({ coverage, off }) => ({
    value: coverage,
    label: LABEL_COVERAGE_TEXT[coverage],
    tip: off ? `${LABEL_COVERAGE_TIPS[coverage]}: ${LABEL_COVERAGE_OFF[off]}` : LABEL_COVERAGE_TIPS[coverage],
    ...off && { disabled: true },
  }))
}

export const LEGEND_TEXT: Record<LegendMode, string> = { solo: 'Solo', highlight: 'Highlight' }
export const LEGEND_TIPS: Record<LegendMode, string> = {
  solo: 'Solo: clicking a legend item hides the others',
  highlight: 'Highlight: clicking a legend item fades the others',
}

/** What a legend click does, SOLO or HIGHLIGHT, each icon drawn in the plot's mode. */
export function legendModeToggleOptions(plotMode: PlotMode, colors?: IconColors): ToggleOption<LegendMode>[] {
  return (['solo', 'highlight'] as const).map(m => ({
    value: m, label: LEGEND_TEXT[m], icon: <SeriesIcon mode={plotMode} show={m} colors={colors} />, tip: LEGEND_TIPS[m],
  }))
}

/** The words a mean toggle uses: what a trace is (`series`, `'year'`; `unit`, its short form, `'yr'`), and a point's
 *  position (`'month'`). */
export interface MeanToggleWords {
  series?: string
  unit?: string
  position?: string
}

/** Each position's mean over every series, a trailing window, or none (`MEAN_MODES`, or those a plot allows): "All
 *  yrs" / "5 yr" / "Off", tips saying what each averages. */
export function meanToggleOptions(modes: readonly MeanMode[], { series = 'year', unit = 'yr', position = 'month' }: MeanToggleWords = {}): ToggleOption<MeanMode>[] {
  return modes.map(m => {
    const window = meanWindow(m)
    if (m === 'off') return { value: m, label: 'Off', tip: 'No means' }
    if (window === undefined) return { value: m, label: `All ${unit}s`, tip: `Each ${position}'s mean over the ${series}s shown` }
    const before = window - 1
    return { value: m, label: `${window} ${unit}`, tip: `Each ${series}'s mean with the ${before === 1 ? series : `${before} ${series}s`} before it` }
  })
}
