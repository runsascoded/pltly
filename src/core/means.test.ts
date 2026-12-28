import { describe, expect, it } from 'vitest'
import { MEAN_MODES, meanLabel, meanLine, meanParam, meanWindow, resolveMeanMode, seriesMeans, type MeanMode } from './means'

describe('MeanMode', () => {
  it('a URL param: `a`, `0` or the window; absent or unknown is the default (`null`)', () => {
    expect(MEAN_MODES.map(m => meanParam.encode(m))).toEqual(['a', '10', '5', '3', '0'])
    expect(meanParam.encode(null)).toEqual(undefined)
    expect([undefined, 'a', '0', '5', '7', '1', '05', 'x', ''].map(s => meanParam.decode(s))).toEqual([null, 'all', 'off', '5', '7', null, null, null, null])
  })

  it('resolves to an allowed mode, else the default; windows and labels', () => {
    expect([resolveMeanMode('5', MEAN_MODES), resolveMeanMode('7', MEAN_MODES), resolveMeanMode(null, ['off', 'all'])]).toEqual(['5', 'all', 'off'])
    expect(MEAN_MODES.map(meanWindow)).toEqual([undefined, 10, 5, 3, undefined])
    expect([...MEAN_MODES.map(m => meanLabel(m)), meanLabel('4' as MeanMode, 'mo')]).toEqual(['avg', '10-yr avg', '5-yr avg', '3-yr avg', '', '4-mo avg'])
  })
})

// 3 years by 3 months; '23's March not in yet
const YEARS = [[4, 6, 8], [6, 10, 2], [8, 2, null]]
// the 2 years before
const PRIOR = [[1, 1, 1], [3, 5, 5]]

describe('seriesMeans', () => {
  it("`'all'`: each month's mean over the years, for each year", () => {
    expect(seriesMeans(YEARS, 'all')).toEqual([[6, 6, 5], [6, 6, 5], [6, 6, 5]])
  })

  it('a window: each year with those before it (counting `prior`); a missing value, or too few years, leaves none', () => {
    expect(seriesMeans(YEARS, '2')).toEqual([[null, null, null], [5, 8, 5], [7, 6, null]])
    expect(seriesMeans(YEARS, '2', PRIOR)).toEqual([[3.5, 5.5, 6.5], [5, 8, 5], [7, 6, null]])
    expect(seriesMeans(YEARS, '3', PRIOR)).toEqual([[8 / 3, 4, 14 / 3], [13 / 3, 7, 5], [6, 6, null]])
  })

  it("`'off'`: none", () => {
    expect(seriesMeans(YEARS, 'off')).toEqual([[null, null, null], [null, null, null], [null, null, null]])
  })
})

describe('meanLine', () => {
  it("`'all'`: each month's mean; a window: the latest years' there, past a year still in progress", () => {
    expect(meanLine(YEARS, 'all')).toEqual([6, 6, 5])
    // March: '22 and '21 ('23 has none)
    expect(meanLine(YEARS, '2')).toEqual([7, 6, 5])
    expect(meanLine(YEARS, '3', PRIOR)).toEqual([6, 6, 5])
    expect(meanLine(YEARS, '5', PRIOR)).toEqual([22 / 5, 24 / 5, null])
    expect(meanLine(YEARS, 'off')).toEqual([null, null, null])
  })
})
