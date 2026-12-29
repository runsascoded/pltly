import { describe, it, expect } from 'vitest'
import { autoMargins, baseSize, didMarginChange } from './margins'

const { round } = Math

describe('autoMargins (plotly autoMargin + doAutoMargin)', () => {
  const margin = { l: 60, r: 10, t: 40, b: 110 }
  const size = { width: 900, height: 540 }

  it('an x axis push: bottom depth at y 0, left overhang at x 0 (pad = min(12, margins) = 10)', () => {
    // b: 150 + 10 beats 110; l: 20 + 10 doesn't beat 60
    expect(autoMargins(margin, size, [{ x: 0, y: 0, l: 20, r: 0, t: 0, b: 150, xl: 0 }])).toEqual({ l: 60, r: 10, t: 40, b: 160, w: 830, h: 340 })
    expect(autoMargins(margin, size, [{ x: 0, y: 0, l: 70, r: 0, t: 0, b: 0, xl: 0 }])).toEqual({ l: 80, r: 10, t: 40, b: 110, w: 810, h: 390 })
  })

  it('combines pushes: a legend below the plot (y −0.25) and the axis push', () => {
    // legend: needs 60px below y = −0.25 of the plot height. Solve with the top margin (t 40 at y 1):
    // b = (70 · 1 + (40 − 540) · −0.25) / 1.25 = 156; the axis push alone needs 160.
    const legend = { x: 0.5, y: -0.25, l: 0, r: 0, t: 0, b: 60 }
    expect(autoMargins(margin, size, [legend])).toEqual({ l: 60, r: 10, t: 40, b: 156, w: 830, h: 344 })
    expect(autoMargins(margin, size, [legend, { x: 0, y: 0, l: 0, r: 0, t: 0, b: 150 }])).toEqual({ l: 60, r: 10, t: 40, b: 160, w: 830, h: 340 })
  })

  it("reserved margins (container-referenced legends) leave the plot `minreducedwidth` / `minreducedheight` (pltly's guard)", () => {
    // a full-width legend reserving the right side (`xref: 'container'`, `yref: 'paper'`): less the requested
    // margin's slack, 900 − 10 = 890, and plotly would leave w = 900 − 60 − 900 < 0. Pushes and requested margins
    // keep their px; reserved margins shrink to what's left of the 900 − 64 = 836px of margin room: 836 − 70 = 766
    expect(autoMargins(margin, size, [], [{ r: 900 }])).toEqual({ l: 60, r: 776, t: 40, b: 110, w: 64, h: 390 })
    // both sides, in proportion: 300 − 60 = 240 and 600 − 10 = 590, scaled by 766 / 830
    const both = autoMargins(margin, size, [], [{ l: 300 }, { r: 600 }])
    expect([both.l, both.r, round(both.w * 1e9) / 1e9]).toEqual([60 + 240 * 766 / 830, 10 + 590 * 766 / 830, 64])
    // under the limit: plotly's, untouched
    expect(autoMargins(margin, size, [], [{ b: 100 }])).toEqual({ l: 60, r: 10, t: 40, b: 110, w: 830, h: 390 })
  })

  it("added margins (pltly's container-referenced colorbars) go past the requested margin and the pushes, not in them", () => {
    // (a reserved 60 fits in the requested 110: plotly's rule; an added 60 goes past it, and past an axis's push)
    expect([
      autoMargins(margin, size, [], [{ b: 60 }]).b,
      autoMargins(margin, size, [], [], [{ b: 60 }]).b,
      autoMargins(margin, size, [{ x: 0, y: 0, l: 0, r: 0, t: 0, b: 150 }], [], [{ b: 60 }]).b,
      autoMargins(margin, size, [], [{ b: 200 }], [{ b: 60 }]).b,
    ]).toEqual([110, 170, 220, 110 + 90 + 60])
  })

  it('base size is the requested margins, rounded; changes within 1px don\'t count', () => {
    const gs = baseSize({ l: 60.4, r: 10, t: 40, b: 109.6 }, size)
    expect(gs).toEqual({ l: 60, r: 10, t: 40, b: 110, w: 830, h: 390 })
    expect([didMarginChange(gs, { ...gs, b: 111, h: 389 }), didMarginChange(gs, { ...gs, b: 112, h: 388 })]).toEqual([false, true])
  })
})
