import { createRequire } from 'node:module'
import { describe, it, expect } from 'vitest'
import { MARKER_SYMBOLS, symbolPath } from './symbols'

const req = createRequire(import.meta.url)
// plotly's d3 (for `round`) reads `self` when it loads
if (!('self' in globalThis)) Object.assign(globalThis, { self: globalThis })
const plotlySymbols: Record<string, { f: (r: number, angle?: number, standoff?: number) => string }> =
  req('plotly.js/src/components/drawing/symbol_defs.js')

describe('symbolPath', () => {
  it("plotly's path for each symbol, at several radii; a circle is drawn as a `<circle>`", () => {
    const radii = [1, 2.345, 3, 3.5, 4.2, 8]
    const paths = (f: (s: string, r: number) => string | null) => Object.fromEntries(MARKER_SYMBOLS.filter(s => s !== 'circle').map(s => [s, radii.map(r => f(s, r))]))
    expect(paths((s, r) => symbolPath(s as never, r))).toEqual(paths((s, r) => plotlySymbols[s].f(r)))
    expect(symbolPath('circle', 3)).toBe(null)
  })

  it('e.g. at radius 3', () => {
    expect([symbolPath('line-ns', 3), symbolPath('square', 3), symbolPath('triangle-up', 3)]).toEqual(['M0,4.2V-4.2', 'M3,3H-3V-3H3Z', 'M-3.46,1.5H3.46L0,-3Z'])
  })
})
