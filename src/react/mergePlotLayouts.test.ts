import { describe, it, expect } from 'vitest'
import { mergePlotLayouts } from './mergePlotLayouts'

describe('mergePlotLayouts', () => {
  it('layers later over earlier, merging axes one level deep', () => {
    expect(mergePlotLayouts<Record<string, unknown>>(
      { paper_bgcolor: '#000', font: { size: 12, color: '#fff' }, xaxis: { gridcolor: '#333', showgrid: true } },
      { xaxis: { fixedrange: true }, yaxis: { fixedrange: true } },
      { font: { size: 10 }, xaxis: { showgrid: false } },
    )).toEqual({
      paper_bgcolor: '#000',
      font: { size: 10 },
      xaxis: { gridcolor: '#333', showgrid: false, fixedrange: true },
      yaxis: { fixedrange: true },
    })
  })

  it("an `undefined` leaves the earlier layer's value, as plotly's template fills in unset attributes", () => {
    expect(mergePlotLayouts<Record<string, unknown>>(
      { paper_bgcolor: '#000', xaxis: { gridcolor: '#333' } },
      { paper_bgcolor: undefined, xaxis: { gridcolor: undefined, range: [0, 1] }, yaxis: undefined },
    )).toEqual({ paper_bgcolor: '#000', xaxis: { gridcolor: '#333', range: [0, 1] } })
  })
})
