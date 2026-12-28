import { describe, expect, it } from 'vitest'
import { DARK_THEME, LIGHT_THEME } from '../core/theme'
import { withMeans } from './means'

const MONTHS = ['Jan', 'Feb', 'Mar']
const year = (name: string, y: (number | null)[], extra: object = {}) => ({ type: 'bar' as const, name, x: MONTHS, y, ...extra })
// '23's March not in yet
const YEARS = [
  year("'21", [4, 6, 8], { hovertemplate: "%{y}<extra>'21</extra>" }),
  year("'22", [6, 10, 2]),
  year("'23", [8, 2, null], { hovertemplate: ['%{y} a', '%{y} b', '%{y} c'] }),
]
const PRIOR = [[1, 1, 1], [3, 5, 5]]
const templates = (data: object[]) => data.map(t => (t as { hovertemplate?: unknown }).hovertemplate)

describe('withMeans: grouped bars', () => {
  it("`'all'`: `layout.groupmeans`, the mean in the hover title; the traces as they are", () => {
    const { data, layout } = withMeans(YEARS, { mode: 'all', plot: 'group', prior: PRIOR, format: ',.0f' })
    expect(data).toEqual(YEARS)
    expect(layout).toEqual({ groupmeans: { hovertemplate: 'avg %{groupmean:,.0f}' } })
  })

  it("a window: the years before as hidden traces, `groupmeans.window`, each row's trailing mean where it has one", () => {
    const { data, layout } = withMeans(YEARS, { mode: '2', plot: 'group', prior: PRIOR, line: { color: '#123' }, underlay: { width: 0 } })
    expect(layout).toEqual({ groupmeans: { window: 2, line: { color: '#123' }, underlay: { width: 0 } } })
    expect(data).toEqual([
      { type: 'bar', name: 'prior 1', x: MONTHS, y: [3, 5, 5], visible: 'legendonly', showlegend: false },
      { ...YEARS[0], hovertemplate: ["%{y} (2-yr avg 3.5)<extra>'21</extra>", "%{y} (2-yr avg 5.5)<extra>'21</extra>", "%{y} (2-yr avg 6.5)<extra>'21</extra>"] },
      { ...YEARS[1], hovertemplate: ['%{y} (2-yr avg 5.0)', '%{y} (2-yr avg 8.0)', '%{y} (2-yr avg 5.0)'] },
      { ...YEARS[2], hovertemplate: ['%{y} a (2-yr avg 7.0)', '%{y} b (2-yr avg 6.0)', '%{y} c'] },
    ])
  })

  it("without years before, the first `n - 1` have no trailing mean; `'off'` hides the lines", () => {
    const { data } = withMeans(YEARS, { mode: '3', plot: 'group', unit: 'season' })
    expect(templates(data)).toEqual([
      ["%{y}<extra>'21</extra>", "%{y}<extra>'21</extra>", "%{y}<extra>'21</extra>"],
      ['%{y}', '%{y}', '%{y}'],
      ['%{y} a (3-season avg 6.0)', '%{y} b (3-season avg 6.0)', '%{y} c'],
    ])
    expect(withMeans(YEARS, { mode: 'off', plot: 'group' })).toEqual({ data: YEARS, layout: { groupmeans: { visible: false } } })
  })
})

describe('withMeans: lines', () => {
  it("`'all'`: a dotted line through each month's mean, in the theme's text color, named in the hover box", () => {
    const { data, layout } = withMeans(YEARS, { mode: 'all', plot: 'lines', theme: DARK_THEME })
    expect(layout).toEqual({})
    expect(data).toEqual([...YEARS, {
      type: 'scatter', mode: 'lines', name: 'avg', x: MONTHS, y: [6, 6, 5],
      line: { color: DARK_THEME.font, width: 3, dash: 'dot' }, showlegend: false, hovertemplate: '%{y:,.1f}<extra>avg</extra>',
    }])
  })

  it("a window: the latest years' mean at each month (reaching back past a year in progress), rows with their own", () => {
    const { data } = withMeans(YEARS, { mode: '3', plot: 'lines', prior: PRIOR, line: { width: 2, opacity: 0.8 }, showlegend: true })
    expect(templates(data)).toEqual([
      ["%{y} (3-yr avg 2.7)<extra>'21</extra>", "%{y} (3-yr avg 4.0)<extra>'21</extra>", "%{y} (3-yr avg 4.7)<extra>'21</extra>"],
      ['%{y} (3-yr avg 4.3)', '%{y} (3-yr avg 7.0)', '%{y} (3-yr avg 5.0)'],
      ['%{y} a (3-yr avg 6.0)', '%{y} b (3-yr avg 6.0)', '%{y} c'],
      '%{y:,.1f}<extra>3-yr avg</extra>',
    ])
    // March: '22, '21 and the year before
    expect(data[3]).toEqual({
      type: 'scatter', mode: 'lines', name: '3-yr avg', x: MONTHS, y: [6, 6, 5],
      line: { color: LIGHT_THEME.font, width: 2, dash: 'dot' }, opacity: 0.8, showlegend: true, hovertemplate: '%{y:,.1f}<extra>3-yr avg</extra>',
    })
    expect(withMeans(YEARS, { mode: 'off', plot: 'lines' })).toEqual({ data: YEARS, layout: {} })
  })
})
