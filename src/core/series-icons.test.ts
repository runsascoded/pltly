import { describe, expect, it } from 'vitest'
import type { PlotMode } from './plot-modes'
import { ICON_H, ICON_W, iconShapes, iconSvg, type IconShow } from './series-icons'

const MODES: PlotMode[] = ['stack', 'group', 'lines']
const SHOWS: IconShow[] = ['all', 'solo', 'highlight']
/** Series drawn, in paint order; faded ones in parentheses. */
const drawn = (mode: PlotMode, show: IconShow) => iconShapes(mode, show).map(sh => sh.faded ? `(${sh.s})` : sh.s).join(' ')

describe('iconShapes', () => {
  it('solo draws one series, highlight fades the others', () => {
    expect(MODES.map(m => SHOWS.map(s => drawn(m, s)))).toEqual([
      ['b a c b a c b a c', 'a a a', '(b) a (c) (b) a (c) (b) a (c)'],
      ['b a c b a c', 'a a a', '(b) a (c) (b) a (c)'],
      ['b a c', 'a', '(b) (c) a'],
    ])
  })
  it('stays inside the icon', () => {
    const outside = MODES.flatMap(m => SHOWS.flatMap(s => iconShapes(m, s))).filter(sh => sh.kind === 'rect'
      ? sh.x < 0 || sh.y < 0 || sh.x + sh.w > ICON_W || sh.y + sh.h > ICON_H
      : sh.points.some(([x, y]) => x < 0 || y < 0 || x > ICON_W || y > ICON_H))
    expect(outside).toEqual([])
  })
})

describe('iconSvg', () => {
  it('gives markup, scaled', () => {
    expect(iconSvg(iconShapes('lines', 'highlight').slice(1), s => `var(--${s})`, 2)).toBe(
      "<svg width='40' height='32' viewBox='0 0 20 16' aria-hidden='true'>"
      + "<polyline points='1,14 6,12 11,13 15,11.5 19,13.5' fill='none' stroke='var(--c)' stroke-width='1.7' stroke-linejoin='round' stroke-linecap='round' opacity='0.5'/>"
      + "<polyline points='1,10 5,5 9,8 13,3.5 19,6' fill='none' stroke='var(--a)' stroke-width='2.2' stroke-linejoin='round' stroke-linecap='round'/>"
      + '</svg>',
    )
  })
})
