import { isValidElement, type ReactElement } from 'react'
import { describe, expect, test } from 'vitest'
import { MEAN_MODES } from '../core/means'
import { labelCoverageOptions, labelOptions } from '../core/plot-modes'
import { labelCoverageToggleOptions, labelToggleOptions, legendModeToggleOptions, meanToggleOptions, modeToggleOptions, valueToggleOptions, type ToggleOption } from './plot-toggles'
import { LabelIcon, SeriesIcon } from './SeriesIcon'

/** An option with its icon as `[component, props]`, to compare. */
const plain = ({ icon, ...o }: ToggleOption<string>) => ({
  ...o,
  ...icon !== undefined && { icon: isValidElement(icon) ? [(icon as ReactElement).type, (icon as ReactElement).props] : icon },
})

describe('plot toggles', () => {
  test('modes: an icon each, for the modes given', () => {
    expect(modeToggleOptions(['stack', 'lines']).map(plain)).toEqual([
      { value: 'stack', label: 'Stacked', tip: 'Stacked bars', icon: [SeriesIcon, { mode: 'stack', show: 'all' }] },
      { value: 'lines', label: 'Lines', tip: 'Lines', icon: [SeriesIcon, { mode: 'lines', show: 'all' }] },
    ])
  })

  test('values: counts, or percents of what `pctOf` names', () => {
    expect(valueToggleOptions({ pctOf: 'each year\'s total' })).toEqual([
      { value: 'n', label: '#', tip: 'Counts' },
      { value: 'pct', label: '%', tip: 'Percent of each year\'s total' },
    ])
  })

  test('labels: all three, those the plot can\'t draw disabled, saying why', () => {
    expect(labelToggleOptions(labelOptions('stack', 'pct', 'total', ['in'])).map(plain)).toEqual([
      { value: 'off', label: 'No labels', tip: 'No value labels', icon: [LabelIcon, { mode: 'off' }] },
      { value: 'in', label: 'Inside', tip: 'Values inside bars (where they fit): the bars are too narrow here', disabled: true, icon: [LabelIcon, { mode: 'in' }] },
      { value: 'out', label: 'Above', tip: 'Values above bars (stacked: each total): every stack is 100%', disabled: true, icon: [LabelIcon, { mode: 'out' }] },
    ])
  })

  test('label coverage: all three, text only, those the plot can\'t draw disabled, saying why', () => {
    expect([labelCoverageToggleOptions(labelCoverageOptions('group')), labelCoverageToggleOptions(labelCoverageOptions('stack'))]).toEqual([
      [
        { value: 'none', label: 'None', tip: 'No value labels' },
        { value: 'highs', label: 'Highs', tip: "Each x's highest bar: its value, and which series" },
        { value: 'all', label: 'All', tip: "Every bar's value, where it fits" },
      ],
      [
        { value: 'none', label: 'None', tip: 'No value labels' },
        { value: 'highs', label: 'Highs', tip: "Each x's highest bar: its value, and which series: a stack's bars don't stand side by side", disabled: true },
        { value: 'all', label: 'All', tip: "Every bar's value, where it fits: a stack's bars don't stand side by side", disabled: true },
      ],
    ])
  })

  test('legend click: SOLO or HIGHLIGHT, drawn in the plot\'s mode', () => {
    expect(legendModeToggleOptions('group', 'mono').map(plain)).toEqual([
      { value: 'solo', label: 'Solo', tip: 'Solo: clicking a legend item hides the others', icon: [SeriesIcon, { mode: 'group', show: 'solo', colors: 'mono' }] },
      { value: 'highlight', label: 'Highlight', tip: 'Highlight: clicking a legend item fades the others', icon: [SeriesIcon, { mode: 'group', show: 'highlight', colors: 'mono' }] },
    ])
  })

  test("means: all years, each window, off; tips saying what each averages, in the plot's words", () => {
    expect(meanToggleOptions(MEAN_MODES)).toEqual([
      { value: 'all', label: 'All yrs', tip: "Each month's mean over the years shown" },
      { value: '10', label: '10 yr', tip: "Each year's mean with the 9 years before it" },
      { value: '5', label: '5 yr', tip: "Each year's mean with the 4 years before it" },
      { value: '3', label: '3 yr', tip: "Each year's mean with the 2 years before it" },
      { value: 'off', label: 'Off', tip: 'No means' },
    ])
    expect(meanToggleOptions(['2', 'all'], { series: 'season', unit: 'szn', position: 'week' })).toEqual([
      { value: '2', label: '2 szn', tip: "Each season's mean with the season before it" },
      { value: 'all', label: 'All szns', tip: "Each week's mean over the seasons shown" },
    ])
  })
})
