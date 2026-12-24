import { describe, it, expect } from 'vitest'
import { errorReporter } from './errors'

describe('errorReporter', () => {
  it('hands on a failure unlike the last, and the same one again once the plot has drawn', () => {
    const r = errorReporter()
    const got: string[] = []
    const onError = (e: Error) => got.push(`${e.name}: ${e.message}`)
    r.report(new Error('a'), onError)
    r.report(new Error('a'), onError)
    r.report('b', onError)
    r.report(new TypeError('b'), onError)
    r.report(new Error('a'), onError)
    r.clear()
    r.report(new Error('a'), onError)
    expect(got).toEqual(['Error: a', 'Error: b', 'TypeError: b', 'Error: a', 'Error: a'])
  })
})
