// A date axis's range, fed back into `layout` (the fade's pinned ranges, a pan's), in a zone that isn't UTC.
// Node applies a `process.env.TZ` set at runtime to later `Date` calls; CI runs in UTC, where the bug doesn't show.
import { afterAll, describe, expect, it } from 'vitest'
import { layoutRange, layoutScene } from './scene'
import type { Layout, Trace } from './schema'
import type { MeasureText } from './legend'

const prevTZ = process.env.TZ
process.env.TZ = 'America/New_York'
afterAll(() => {
  if (prevTZ === undefined) delete process.env.TZ
  else process.env.TZ = prevTZ
})

const measureText: MeasureText = (text, font) => ({ width: text.length * 6, height: font.size, ascent: 10, descent: 3 })
const data: Trace[] = [{ type: 'scatter', mode: 'lines', x: ['2024-01-01', '2024-01-10'], y: [1, 2] }]
const LAYOUT: Layout = { width: 500, height: 300, showlegend: false }
const xRange = (layout: Layout) => layoutScene(data, layout, { width: 500, height: 300, measureText }).xaxis.range
const HOUR = 3600e3

describe('`layoutRange`', () => {
  it('gives date axes plotly\'s date strings, which read back to the same range', () => {
    expect(new Date(Date.UTC(2024, 0, 1)).getTimezoneOffset()).toBe(5 * 60)
    const range = xRange(LAYOUT)
    expect(range).toEqual([Date.UTC(2024, 0, 1), Date.UTC(2024, 0, 10)])
    const scene = layoutScene(data, LAYOUT, { width: 500, height: 300, measureText })
    expect(layoutRange(scene.xaxis)).toEqual(['2024-01-01', '2024-01-10'])
    expect(xRange({ ...LAYOUT, xaxis: { range: layoutRange(scene.xaxis) } })).toEqual(range)
    // a number there is local time, as in plotly (`dt2ms`), so ms since the epoch move by the zone's offset
    expect(xRange({ ...LAYOUT, xaxis: { range } })).toEqual([range[0] - 5 * HOUR, range[1] - 5 * HOUR])
  })

  it('leaves other axes\' ranges as numbers', () => {
    const scene = layoutScene(data, LAYOUT, { width: 500, height: 300, measureText })
    expect(layoutRange(scene.yaxis)).toEqual(scene.yaxis.range)
  })
})
