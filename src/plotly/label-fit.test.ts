import { describe, expect, it } from 'vitest'
import { insideFit, labelPx, placeAbove } from './label-fit'

describe('labelPx', () => {
  it('sums the characters of every format `fmtNum` / `fmtPct` give', () => {
    expect(['0', '28k', '2.3M', '1.5B', '40%', '4.5%', '-3k'].map(t => Math.round(labelPx(t) * 10) / 10)).toEqual([7, 20.5, 27.3, 25.5, 25.8, 29.8, 18.5])
  })
})

describe('insideFit', () => {
  const texts = ['400k', '28k']
  it('across a bar that holds the widest at 8px; along it down to one line at 8px; else not at all', () => {
    // "400k" is 27.5px at 11px, so 20 at 8px, and 3px on each side
    expect([27, 26, 25, 16, 15.8, 11.7].map(px => insideFit(texts, px))).toEqual(['across', 'across', 'along', 'along', null, null])
  })
})

describe('placeAbove', () => {
  // six 10px bars, 26px labels: the peak and the shoulder clear their neighbors; edge labels overflow
  const tops = [10, 40, 100, 60, 65, 30]
  const bars = tops.map((top, i) => ({ x: 5 + 10 * i, w: 10, top }))
  const opts = { h: 13, pad: 4, xMin: 0, xMax: 60 }
  it('labels the peaks that clear their neighbors', () => {
    expect(placeAbove(bars, tops.map(() => 26), opts)).toEqual([false, false, true, false, true, false])
  })
  it('labels every bar when labels are no wider than bars', () => {
    expect(placeAbove(bars, tops.map(() => 10), opts)).toEqual(tops.map(() => true))
  })
  it('skips a label that would overlap one already placed', () => {
    // the middle label overlaps both of its neighbors' labels, which don't overlap each other
    const flat = [50, 50, 50].map((top, i) => ({ x: 15 + 15 * i, w: 10, top }))
    expect(placeAbove(flat, [26, 26, 26], opts)).toEqual([true, false, true])
  })
  it('checks as far as the widest label reaches, not just its own width', () => {
    // the first label spans [0, 80]; the third, 10px wide at 75, is under it
    const wide = [100, 10, 95].map((top, i) => ({ x: 40 + 17.5 * i, w: 10, top }))
    expect(placeAbove(wide, [80, 10, 10], { ...opts, xMax: 100 })).toEqual([true, true, false])
  })
  it('leaves empty bars alone', () => {
    expect(placeAbove([{ x: 20, w: 10, top: 0 }, { x: 40, w: 10, top: 5 }], [10, 10], opts)).toEqual([false, true])
  })
})
