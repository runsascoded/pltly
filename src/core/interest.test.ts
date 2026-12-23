import { describe, it, expect } from 'vitest'
import { interestOrder, interestPriority } from './interest'

describe('interestOrder', () => {
  it('last, max, min, first; then peaks and troughs by prominence; then the rest from the end', () => {
    //            0  1  2  3  4  5  6  7  8  9
    const ys = [5, 7, 6, 9, 2, 4, 3, 8, 7, 6]
    // last 9; max 3 (9); min 4 (2); first 0; peaks: 1 (7: bases 5 | 6, prominence 1), 7 (8: bases 2 | 6,
    // prominence 2), 5 (4: bases 2 | 3, prominence 1); troughs: 2 (6: bases 7 | 9 → -7 | -9, prominence 1),
    // 6 (3: bases 4 | 8, prominence 1); ties go to the later point; then 8
    expect(interestOrder(ys)).toEqual([9, 3, 4, 0, 7, 6, 5, 2, 1, 8])
  })

  it("deaths per year: the current year, the first (the max), the min, then the bump and dip before it", () => {
    const deaths = [747, 723, 703, 627, 590, 556, 589, 542, 604, 697, 707]
    expect(interestOrder(deaths)).toEqual([10, 0, 7, 6, 5, 9, 8, 4, 3, 2, 1])
  })

  it('ties: the latest max and min; among peaks, a plateau counts once, at its first point', () => {
    // max: 2 (the latest 3); min: 5 (the latest 1, also the last); peaks 1 (the plateau, prominence 2) and 4
    // (prominence 1), trough 3 (prominence 1)
    expect(interestOrder([1, 3, 3, 1, 2, 1])).toEqual([5, 2, 0, 1, 4, 3])
  })

  it('missing values are left out', () => {
    expect(interestOrder([null, 2, undefined, NaN, 5, 1])).toEqual([5, 4, 1])
    expect(interestOrder([])).toEqual([])
    expect(interestOrder([null])).toEqual([])
  })
})

describe('interestPriority', () => {
  it("one per point, highest for the most interesting; -1 where there's no value", () => {
    // order: 4 (last, max), 0 (min, first), 3 (trough), 2 (peak)
    expect(interestPriority([5, null, 7, 6, 9])).toEqual([3, -1, 1, 2, 4])
  })
})
