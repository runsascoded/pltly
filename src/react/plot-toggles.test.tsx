import { isValidElement, type ReactElement } from 'react'
import { describe, expect, test } from 'vitest'
import { labelOptions } from '../core/plot-modes'
import { labelToggleOptions, legendModeToggleOptions, modeToggleOptions, valueToggleOptions, type ToggleOption } from './plot-toggles'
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

  test('legend click: SOLO or HIGHLIGHT, drawn in the plot\'s mode', () => {
    expect(legendModeToggleOptions('group', 'mono').map(plain)).toEqual([
      { value: 'solo', label: 'Solo', tip: 'Solo: clicking a legend item hides the others', icon: [SeriesIcon, { mode: 'group', show: 'solo', colors: 'mono' }] },
      { value: 'highlight', label: 'Highlight', tip: 'Highlight: clicking a legend item fades the others', icon: [SeriesIcon, { mode: 'group', show: 'highlight', colors: 'mono' }] },
    ])
  })
})
