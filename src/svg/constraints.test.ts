import { describe, expect, it } from 'vitest'
import { constraintGroups, dragLinks, enforce, fixedAxes, linkedZoom, scaleZoom, type ConstraintGroup } from './constraints'
import type { AxisId, Layout } from './schema'
import type { AxisType } from './ticks'

const linear = (): AxisType => 'linear'
/** Ranges to 1e-9 (float noise: `-10.000000000000002`). */
const rounded = <T extends Partial<Record<AxisId, [number, number]>>>(ranges: T): T =>
  Object.fromEntries(Object.entries(ranges).map(([id, r]) => [id, r!.map(v => +v.toFixed(9))])) as T
const round2 = (r: [number, number]) => r.map(v => +v.toFixed(9))

describe('constraintGroups (plotly `constraints.ts#handleDefaults` / `updateConstraintGroups`)', () => {
  const groups = (layout: Layout, ids: AxisId[] = ['x', 'x2', 'y', 'y2'], typeOf: (id: AxisId) => AxisType = linear) => constraintGroups(layout, ids, typeOf)
  it("an axis's scale relative to its anchor's: `scaleratio` (0 or unset: 1)", () => {
    expect([
      groups({ yaxis: { scaleanchor: 'x' } }),
      groups({ xaxis: { scaleanchor: 'y', scaleratio: 2 } }),
      groups({ xaxis: { scaleanchor: 'y', scaleratio: 0 } }),
      groups({}),
    ]).toEqual<ConstraintGroup[][]>([
      [{ y: 1, x: 1 }],
      [{ x: 2, y: 1 }],
      [{ x: 1, y: 1 }],
      [],
    ])
  })

  it('an axis anchored to one in another group joins it, at that scale', () => {
    // x's group is { x: 2, y: 1 }; x2 joins it at 3 times x's scale
    expect(groups({ xaxis: { scaleanchor: 'y', scaleratio: 2 }, xaxis2: { scaleanchor: 'x', scaleratio: 3 } })).toEqual([{ x: 2, y: 1, x2: 6 }])
  })

  it("no loops, no anchors of another type or not in use (they're ignored)", () => {
    expect([
      groups({ xaxis: { scaleanchor: 'y' }, yaxis: { scaleanchor: 'x', scaleratio: 5 } }),
      groups({ yaxis: { scaleanchor: 'x' } }, ['x', 'y'], id => id === 'x' ? 'date' : 'linear'),
      groups({ yaxis: { scaleanchor: 'x2' } }, ['x', 'y']),
    ]).toEqual<ConstraintGroup[][]>([[{ x: 1, y: 1 }], [], []])
  })
})

describe('enforce (plotly `constraints.ts#enforce`, a first draw)', () => {
  const axes = (x: [number, number], xLen: number, y: [number, number], yLen: number) => ({ x: { range: x, length: xLen }, y: { range: y, length: yLen } })
  it('the axis with more px per unit widens its range to match, about its middle', () => {
    // x: 400px / 60 = 6.67 px per unit, y: 300px / 60 = 5: x widens by 4/3
    expect(rounded(enforce([{ x: 1, y: 1 }], axes([0, 60], 400, [0, 60], 300), {}))).toEqual({ x: [-10, 70] })
  })

  it('about its `constraintoward`', () => {
    expect([
      rounded(enforce([{ x: 1, y: 1 }], axes([0, 60], 400, [0, 60], 300), { xaxis: { constraintoward: 'left' } })),
      rounded(enforce([{ x: 1, y: 1 }], axes([0, 60], 400, [0, 60], 300), { xaxis: { constraintoward: 'right' } })),
      rounded(enforce([{ x: 1, y: 1 }], axes([0, 60], 300, [0, 60], 400), { yaxis: { constraintoward: 'top' } })),
    ]).toEqual([{ x: [0, 80] }, { x: [-20, 60] }, { y: [-20, 60] }])
  })

  it('scales in their ratio: x at twice y’s, y widens', () => {
    // x: 400 / 60 / 2 = 3.33 per scaled unit, y: 300 / 60 = 5; y widens by 1.5, to 300px / 90 (half x's 6.67)
    expect(rounded(enforce([{ x: 2, y: 1 }], axes([0, 60], 400, [0, 60], 300), {}))).toEqual({ y: [-15, 75] })
  })

  it('scales already matched (within 1e-6) stay', () => {
    expect([
      enforce([{ x: 1, y: 1 }], axes([0, 40], 400, [0, 30], 300), {}),
      enforce([{ x: 1, y: 1 }], axes([0, 40], 400, [0, 30.00001], 300), {}),
    ]).toEqual([{}, {}])
  })
})

describe('scaleZoom / linkedZoom', () => {
  it('scaleZoom: a range scaled about a fraction of it', () => {
    expect([scaleZoom([0, 10], 2, 0.5), scaleZoom([0, 10], 2, 0), scaleZoom([0, 10], 0.5, 1)]).toEqual([[-5, 15], [0, 20], [5, 10]])
  })

  it("linkedZoom: zoomed by as much as the dragged axis (to fractions f0..f1), about the range's center", () => {
    expect([linkedZoom([0, 100], 0.2, 0.6), linkedZoom([0, 100], 0, 1), linkedZoom([10, 20], 0.5, 0.75)].map(round2)).toEqual([[30, 70], [0, 100], [13.75, 16.25]])
  })
})

describe('dragLinks (plotly `dragbox.ts#calcLinks`)', () => {
  const tomat: ConstraintGroup[] = [{ y: 1, x: 1 }]
  it("tomat's panels: the main one is constrained; each marginal carries the main panel's other axis", () => {
    expect([
      dragLinks(tomat, ['x'], ['y']),
      dragLinks(tomat, ['x'], ['y2']),
      dragLinks(tomat, ['x2'], ['y']),
      dragLinks([], ['x'], ['y']),
    ]).toEqual([
      { x: [], y: [], constrained: true },
      { x: ['y'], y: [], constrained: false },
      { x: [], y: ['x'], constrained: false },
      { x: [], y: [], constrained: false },
    ])
  })

  it('a constrained drag carries all its outside links along x', () => {
    expect([
      dragLinks([{ x: 1, x2: 1 }], ['x'], ['y']),
      dragLinks([{ x: 1, y: 1, x2: 1 }], ['x'], ['y']),
    ]).toEqual([
      { x: ['x2'], y: [], constrained: false },
      { x: ['x2'], y: [], constrained: true },
    ])
  })
})

describe('fixedAxes', () => {
  it('`fixedrange` axes, and every axis constrained with one', () => {
    expect([
      [...fixedAxes([{ x: 1, y: 1 }], { yaxis: { fixedrange: true } })],
      [...fixedAxes([{ x: 1, y: 1 }], { xaxis2: { fixedrange: true } })],
      [...fixedAxes([], {})],
    ]).toEqual([['y', 'x'], ['x2'], []])
  })
})
