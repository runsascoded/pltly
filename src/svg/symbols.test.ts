import { describe, it, expect } from 'vitest'
import { symbolPath } from './symbols'

describe('symbolPath', () => {
  it("plotly's paths, at 1.4 × the radius rounded to 2 places; a circle has none", () => {
    expect([symbolPath('circle', 3), symbolPath('line-ns', 3), symbolPath('line-ew', 3), symbolPath('line-ns', 2.345)]).toEqual([
      null, 'M0,4.2V-4.2', 'M4.2,0H-4.2', 'M0,3.28V-3.28',
    ])
  })
})
