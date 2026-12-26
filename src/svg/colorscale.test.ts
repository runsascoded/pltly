import { describe, expect, test } from 'vitest'
import { COLORSCALES } from './colorscale'
import { COLORSCALE_NAMES, isColorScale } from './colorscale-check'

describe('colorscale names', () => {
  test('the schema checks the names `colorscale.ts` has colors for', () => {
    expect([...COLORSCALE_NAMES]).toEqual(Object.keys(COLORSCALES))
  })
  test('a name, or stops from 0 to 1 in colors `parseColor` reads (hex, rgb, hsl)', () => {
    expect([
      'Viridis', 'viridis', [[0, '#f00'], [1, 'rgb(0,0,255)']], [[0, '#f00'], [0.9, '#00f']], [[0, '#f00'], [1, 'blue']],
    ].map(isColorScale)).toEqual([true, false, true, false, false])
  })
})
