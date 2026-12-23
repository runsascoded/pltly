import { describe, expect, it } from 'vitest'
import { stackOpts, stackTraces, type Stacked } from './stack'

const INFER = { groupnorm: '', stackgaps: 'infer zero' } as const

describe('stackTraces (plotly scatter stacking)', () => {
  it('sums each trace onto the ones before it; hover shows its own value', () => {
    expect(stackTraces([
      { x: [1, 2, 3], y: [1, 2, 3] },
      { x: [1, 2, 3], y: [10, 20, 30] },
    ], INFER)).toEqual<Stacked[]>([
      { x: [1, 2, 3], y: [1, 2, 3], s: [1, 2, 3], i: [0, 1, 2], gap: [false, false, false] },
      { x: [1, 2, 3], y: [11, 22, 33], s: [10, 20, 30], i: [0, 1, 2], gap: [false, false, false] },
    ])
  })

  it('`groupnorm`: shares of each x\'s total, as percents or fractions', () => {
    const traces = [{ x: [1, 2], y: [1, 3] }, { x: [1, 2], y: [3, 1] }]
    expect([
      stackTraces(traces, { ...INFER, groupnorm: 'percent' }).map(t => [t.y, t.s]),
      stackTraces(traces, { ...INFER, groupnorm: 'fraction' }).map(t => [t.y, t.s]),
    ]).toEqual([
      [[[25, 75], [25, 75]], [[100, 100], [75, 25]]],
      [[[0.25, 0.75], [0.25, 0.75]], [[1, 1], [0.75, 0.25]]],
    ])
  })

  it("every trace gets every x: 0 where it has none ('infer zero'), or its neighbors' line ('interpolate')", () => {
    const traces = [{ x: [1, 3], y: [1, 3] }, { x: [2, 3], y: [10, 10] }]
    expect(stackTraces(traces, INFER)).toEqual<Stacked[]>([
      { x: [1, 2, 3], y: [1, 0, 3], s: [1, 0, 3], i: [0, null, 1], gap: [false, true, false] },
      { x: [1, 2, 3], y: [1, 10, 13], s: [0, 10, 10], i: [null, 0, 1], gap: [true, false, false] },
    ])
    expect(stackTraces(traces, { ...INFER, stackgaps: 'interpolate' }).map(t => t.y)).toEqual([[1, 2, 3], [11, 12, 13]])
  })

  it('a missing y is a gap: 0, or interpolated (the ends hold the nearest value)', () => {
    const traces = [{ x: [1, 2, 3, 4], y: [undefined, 2, undefined, 4] }]
    expect([
      stackTraces(traces, INFER)[0],
      stackTraces(traces, { ...INFER, stackgaps: 'interpolate' })[0].s,
    ]).toEqual([
      { x: [1, 2, 3, 4], y: [0, 2, 0, 4], s: [0, 2, 0, 4], i: [0, 1, 2, 3], gap: [true, false, true, false] },
      [2, 2, 3, 4],
    ])
  })

  it('points sort by x, keeping their data index; points without an x drop out', () => {
    expect(stackTraces([{ x: [3, 1, undefined, 2], y: [30, 10, 5, 20] }], INFER)).toEqual<Stacked[]>([
      { x: [1, 2, 3], y: [10, 20, 30], s: [10, 20, 30], i: [1, 3, 0], gap: [false, false, false] },
    ])
  })
})

describe('stackOpts', () => {
  it("each option from the first trace that sets it, else plotly's default", () => {
    expect([
      stackOpts([{}, {}]),
      stackOpts([{}, { groupnorm: 'percent' }, { groupnorm: 'fraction', stackgaps: 'interpolate' }]),
    ]).toEqual([
      { groupnorm: '', stackgaps: 'infer zero' },
      { groupnorm: 'percent', stackgaps: 'interpolate' },
    ])
  })
})
