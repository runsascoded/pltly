import { describe, it, expect } from 'vitest'
import { alignDualAxes } from './dual-axis'

describe('alignDualAxes', () => {
  it('aligns Deaths (0–40) vs Ratio (0–1.6)', () => {
    const result = alignDualAxes({ range1: [0, 40], range2: [0, 1.6] })
    expect(result).not.toBeNull()
    expect(result!.yaxis.range[0]).toBe(0)
    expect(result!.yaxis2.range[0]).toBe(0)
    expect(result!.yaxis.range[1]).toBeGreaterThanOrEqual(40)
    expect(result!.yaxis2.range[1]).toBeGreaterThanOrEqual(1.6)
    // Both axes have same tick count
    const n1 = Math.round((result!.yaxis.range[1] - result!.yaxis.range[0]) / result!.yaxis.dtick)
    const n2 = Math.round((result!.yaxis2.range[1] - result!.yaxis2.range[0]) / result!.yaxis2.dtick)
    expect(n1).toBe(n2)
    expect(n1).toBe(result!.tickCount)
  })

  it('aligns very different scales: 0–700 vs 0–2.5', () => {
    const result = alignDualAxes({ range1: [0, 700], range2: [0, 2.5] })
    expect(result).not.toBeNull()
    expect(result!.yaxis.range[0]).toBe(0)
    expect(result!.yaxis2.range[0]).toBe(0)
    expect(result!.yaxis.range[1]).toBeGreaterThanOrEqual(700)
    expect(result!.yaxis2.range[1]).toBeGreaterThanOrEqual(2.5)
    const n1 = Math.round((result!.yaxis.range[1] - result!.yaxis.range[0]) / result!.yaxis.dtick)
    const n2 = Math.round((result!.yaxis2.range[1] - result!.yaxis2.range[0]) / result!.yaxis2.dtick)
    expect(n1).toBe(n2)
  })

  it('handles negative-to-positive range: -10 to 40 vs 0 to 2', () => {
    const result = alignDualAxes({ range1: [-10, 40], range2: [0, 2] })
    expect(result).not.toBeNull()
    expect(result!.yaxis.range[0]).toBeLessThanOrEqual(-10)
    expect(result!.yaxis.range[1]).toBeGreaterThanOrEqual(40)
    expect(result!.yaxis2.range[0]).toBe(0)
    expect(result!.yaxis2.range[1]).toBeGreaterThanOrEqual(2)
    const n1 = Math.round((result!.yaxis.range[1] - result!.yaxis.range[0]) / result!.yaxis.dtick)
    const n2 = Math.round((result!.yaxis2.range[1] - result!.yaxis2.range[0]) / result!.yaxis2.dtick)
    expect(n1).toBe(n2)
  })

  it('produces nice (round) tick intervals', () => {
    const result = alignDualAxes({ range1: [0, 37], range2: [0, 1.3] })
    expect(result).not.toBeNull()
    // dtick should be from the 1-2-2.5-5 family
    const isNice = (d: number) => {
      const pow = Math.floor(Math.log10(d))
      const base = Math.pow(10, pow)
      const norm = d / base
      return [1, 2, 2.5, 5, 10].some(s => Math.abs(norm - s) < 1e-10)
    }
    expect(isNice(result!.yaxis.dtick)).toBe(true)
    expect(isNice(result!.yaxis2.dtick)).toBe(true)
  })

  it('keeps tick count in range', () => {
    const result = alignDualAxes({
      range1: [0, 100],
      range2: [0, 3],
      minTicks: 4,
      maxTicks: 8,
    })
    expect(result).not.toBeNull()
    expect(result!.tickCount).toBeGreaterThanOrEqual(4)
    expect(result!.tickCount).toBeLessThanOrEqual(8)
  })

  it('respects includeZero: true (default)', () => {
    const result = alignDualAxes({ range1: [5, 40], range2: [0.3, 1.6] })
    expect(result).not.toBeNull()
    expect(result!.yaxis.range[0]).toBe(0)
    expect(result!.yaxis2.range[0]).toBe(0)
  })

  it('respects includeZero: false', () => {
    const result = alignDualAxes({
      range1: [50, 90],
      range2: [3, 7],
      includeZero: false,
    })
    expect(result).not.toBeNull()
    // Ranges should start near the data min, not at 0
    expect(result!.yaxis.range[0]).toBeGreaterThan(0)
    expect(result!.yaxis2.range[0]).toBeGreaterThan(0)
  })

  it('returns null for zero-span ranges', () => {
    expect(alignDualAxes({ range1: [5, 5], range2: [0, 10] })).toBeNull()
    expect(alignDualAxes({ range1: [0, 10], range2: [3, 3] })).toBeNull()
  })

  it('returns null for non-finite ranges', () => {
    expect(alignDualAxes({ range1: [0, Infinity], range2: [0, 10] })).toBeNull()
    expect(alignDualAxes({ range1: [NaN, 10], range2: [0, 10] })).toBeNull()
  })

  it('minimizes wasted space', () => {
    // 0–40 with dtick=5 gives exactly 8 ticks, no waste
    const result = alignDualAxes({
      range1: [0, 40],
      range2: [0, 1.6],
      minTicks: 4,
      maxTicks: 8,
    })
    expect(result).not.toBeNull()
    // Left axis should have minimal waste (ideally 0 for 0–40 with dtick=5 or dtick=10)
    const waste1 = result!.yaxis.range[1] - 40
    expect(waste1).toBeLessThanOrEqual(10) // at most one extra tick of padding
  })

  it('handles small ranges', () => {
    const result = alignDualAxes({ range1: [0, 0.05], range2: [0, 0.003] })
    expect(result).not.toBeNull()
    expect(result!.yaxis.dtick).toBeGreaterThan(0)
    expect(result!.yaxis2.dtick).toBeGreaterThan(0)
    expect(result!.yaxis.range[1]).toBeGreaterThanOrEqual(0.05)
    expect(result!.yaxis2.range[1]).toBeGreaterThanOrEqual(0.003)
  })
})
