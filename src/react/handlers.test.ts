import { describe, expect, it } from 'vitest'
import { both } from './handlers'

describe('both', () => {
  it('calls the first, then the second; either alone; neither is undefined', () => {
    const calls: string[] = []
    const a = (e: number) => { calls.push(`a${e}`) }
    const b = (e: number) => { calls.push(`b${e}`) }
    both(a, b)!(1)
    both(a)!(2)
    both(undefined, b)!(3)
    expect({ calls, neither: both<number>() }).toEqual({ calls: ['a1', 'b1', 'a2', 'b3'], neither: undefined })
  })
})
