import { describe, expect, it } from 'vitest'
import { colorbarHighlight, highlightCount, highlightMatch, highlightRange, yOfZ, zAtY } from './colorbarHighlight'
import type { MeasureText } from './legend'
import { heatmap } from './modules'
import { layoutScene } from './scene'
import type { ColorBar } from './schema'
import { defaultColorbarLabel } from './useColorbarHighlight'
import { heatmapCells } from './heatmap'

const measure: MeasureText = (text, font) => ({ width: text.length * 6, height: font.size, ascent: 10, descent: 3 })
/** A heatmap of `z`'s values, 200px tall (its bar, 180px of scale), with `colorbar` */
const scene = (z: number[][], colorbar: ColorBar = {}, zmin?: number, zmax?: number) => layoutScene(
  [{ type: 'heatmap', z, zmin, zmax, colorbar }],
  { width: 500, height: 300, margin: { l: 50, r: 50, t: 50, b: 50 } },
  { width: 500, height: 300, measureText: measure, modules: [heatmap] },
)

describe('`colorbar.highlight`', () => {
  const zrange: [number, number] = [0, 50]

  it("resolves: `'near'` by default, a 5% band; `false` is off", () => {
    expect([colorbarHighlight({}), colorbarHighlight({ highlight: 'above', highlightband: 0.1 }), colorbarHighlight({ highlight: false })]).toEqual([
      { mode: 'near', band: 0.05 },
      { mode: 'above', band: 0.1 },
      null,
    ])
  })

  it("each mode's range: near v (± the band, within the color range), at or above it, at or below it; v clamped to the range", () => {
    const near = { mode: 'near', band: 0.05 } as const
    expect([
      highlightRange(25, near, zrange),
      highlightRange(1, near, zrange),
      highlightRange(25, { mode: 'near', band: 0.2 }, zrange),
      highlightRange(45, { mode: 'above', band: 0.05 }, zrange),
      highlightRange(5, { mode: 'below', band: 0.05 }, zrange),
      highlightRange(80, { mode: 'above', band: 0.05 }, zrange),
      highlightRange(-3, { mode: 'below', band: 0.05 }, zrange),
    ]).toEqual([[22.5, 27.5], [0, 3.5], [15, 35], [45, 50], [0, 5], [50, 50], [0, 0]])
  })

  it("cells match by their color's value: z clamped to the color range, so those past `zmax` match as `zmax`", () => {
    const zs = Array.from({ length: 60 }, (_, z) => z)
    const matching = (range: [number, number]) => zs.filter(z => highlightMatch(z, range, zrange))
    expect([matching([22.5, 27.5]), matching([47, 50]), matching([0, 2])]).toEqual([
      [23, 24, 25, 26, 27],
      [47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59],
      [0, 1, 2],
    ])
    expect([-4, 0, 1].filter(z => highlightMatch(z, [0, 0.5], zrange))).toEqual([-4, 0])
    expect(highlightCount([zs, [undefined]], [45, 50], zrange)).toEqual(15)
  })

  it("a pixel y on the bar ↔ its value: `zrange[0]` at the bottom, `zrange[1]` at the top; off the bar, the nearest end", () => {
    const fill = { y: 100, height: 200 }
    expect([300, 200, 100, 150, 20, 400].map(y => zAtY(fill, zrange, y))).toEqual([0, 25, 50, 37.5, 50, 0])
    expect([0, 25, 50, 37.5].map(z => yOfZ(fill, zrange, z))).toEqual([300, 200, 100, 150])
  })

  it("the scene: each bar's value range (its colors', and its heatmap's) and highlight; each cell's own z (not clamped)", () => {
    const s = scene([[0, 10], [20, 60]], { highlight: 'below', highlightband: 0.1 }, 0, 50)
    expect([s.colorbars[0].zrange, s.colorbars[0].highlight, s.heatmaps[0].zrange, heatmapCells(s.heatmaps[0].image, s.plot).map(c => c.z)]).toEqual([
      [0, 50], { mode: 'below', band: 0.1 }, [0, 50], [0, 10, 20, 60],
    ])
    expect([scene([[0, 1]], { highlight: false }).colorbars[0].highlight, scene([[0, 1]]).colorbars[0].highlight]).toEqual([null, { mode: 'near', band: 0.05 }])
  })

  it("the marker's default text: to the digits a pixel of the bar tells apart, in its tick format", () => {
    const text = (zrange: [number, number], zs: number[]) => {
      const cb = scene([zrange], {}, ...zrange).colorbars[0]
      return [cb.fill.height, ...zs.map(z => defaultColorbarLabel(cb, z))]
    }
    expect([
      // 450 over 180px: 2.5 a pixel
      text([200, 650], [571.1371, 200, 649.6]),
      // 50: 0.28 a pixel
      text([0, 50], [18.5123, 25, 0.04]),
      // 0.5: 0.0028
      text([0, 0.5], [0.123456, 0.25]),
      // 20,000: 111 a pixel
      text([0, 20000], [12345.6, 19960]),
    ]).toEqual([
      [180, '571', '200', '650'],
      [180, '18.5', '25', '0'],
      [180, '0.123', '0.25'],
      [180, '12.3k', '20k'],
    ])
  })
})
