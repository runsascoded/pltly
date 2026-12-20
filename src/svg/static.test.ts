import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Resvg } from '@resvg/resvg-js'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { fontMeasureText } from './fontMeasure'
import { layoutScene, type LayoutSceneOpts } from './scene'
import type { Layout, Trace } from './schema'
import { sceneToSvg } from './static'
import { SceneSvg } from './SvgPlot'

const font = (weight: number) => fileURLToPath(new URL(`./fixtures/Inter-${weight}.ttf`, import.meta.url))
const measureText = fontMeasureText([400, 600].map(weight => ({ family: 'Inter', weight, data: new Uint8Array(readFileSync(font(weight))) })))

// a bit of everything that has a color of its own, or an `id`
const data: Trace[] = [
  { type: 'bar', name: 'Solid', x: [1, 2, 3], y: [3, 5, 2], text: ['3', '5', '2'], marker: { color: '#4c78a8' } },
  { type: 'bar', name: 'Striped', x: [1, 2, 3], y: [1, 2, 4], marker: { color: '#f58518', pattern: { shape: '/' } } },
  { type: 'scatter', name: 'Line', mode: 'lines+markers', x: [1, 2, 3], y: [-1, 6, 3], line: { color: '#54a24b' }, yaxis: 'y2' },
]
const layout: Layout = {
  barmode: 'stack',
  title: 'A title',
  font: { family: 'Inter' },
  margin: { l: 50, r: 50, t: 50, b: 50 },
  xaxis: { title: 'Years', showline: true, ticks: 'outside', showgrid: true },
  yaxis2: { overlaying: 'y', side: 'right' },
  shapes: [{ type: 'line', xref: 'paper', x0: 0, x1: 1, y0: 4, y1: 4 }],
  annotations: [{ x: 2, y: 7, text: 'A <b>note</b>', showarrow: true, arrowhead: 0 }],
}
const sceneOf = (opts: Partial<LayoutSceneOpts> = {}) => layoutScene(data, layout, { width: 500, height: 300, measureText, themeColors: {}, ...opts })

/** The colors of every `fill` and `stroke`, sorted. */
const paints = (svg: string) => [...new Set(Array.from(svg.matchAll(/ (?:fill|stroke)="([^"]*)"/g), m => m[1].replace(/url\(.*\)/, 'url')))].sort()

/** Each pixel resvg draws at `points`, as `[r, g, b]`. */
function pixels(svg: string, points: [number, number][]) {
  const image = new Resvg(svg, { font: { fontFiles: [font(400), font(600)], loadSystemFonts: false, defaultFontFamily: 'Inter' } }).render()
  return { size: [image.width, image.height], at: points.map(([x, y]) => [...image.pixels.subarray(4 * (y * image.width + x), 4 * (y * image.width + x) + 3)]) }
}

describe('sceneToSvg', () => {
  it('an SVG document, without the CSS for its place in a page', () => {
    const root = (svg: string) => svg.slice(0, svg.indexOf('>') + 1)
    expect(root(sceneToSvg(sceneOf()))).toBe('<svg xmlns="http://www.w3.org/2000/svg" class="pltly-svg" width="500" height="300" viewBox="0 0 500 300" font-family="Inter" overflow="visible">')
    expect(root(renderToStaticMarkup(createElement(SceneSvg, { scene: sceneOf() })))).toBe('<svg class="pltly-svg" width="500" height="300" viewBox="0 0 500 300" font-family="Inter" style="display:block;overflow:visible">')
  })

  it('`themeColors`: no CSS variables anywhere', () => {
    const marks = ['#4c78a8', '#54a24b', '#f58518']
    expect(paints(sceneToSvg(sceneOf()))).toEqual(['#000', '#444', ...marks, '#fff', 'none', 'rgb(238, 238, 238)', 'rgba(0,0,0,0)', 'transparent', 'url'].sort())
    expect(paints(sceneToSvg(sceneOf({ themeColors: { paper: '#111', plot: '#222', text: '#ddd', grid: '#333', line: '#555', zeroline: '#666' } }))))
      .toEqual(['#111', '#222', '#333', '#555', '#666', '#ddd', ...marks, '#fff', 'none', 'rgba(0,0,0,0)', 'transparent', 'url'].sort())
  })

  it('`idPrefix` keeps the ids of two charts in a page apart', () => {
    const ids = (svg: string) => Array.from(svg.matchAll(/ id="([^"]*)"/g), m => m[1])
    const [a, b] = ['a', 'b'].map(idPrefix => ids(sceneToSvg(sceneOf(), { idPrefix })))
    expect([a.length > 0, a.filter(id => b.includes(id))]).toEqual([true, []])
    expect(b.map(id => id.replace('bR', 'aR'))).toEqual(a)
  })

  it('resvg draws it', () => {
    const scene = sceneOf({ themeColors: { paper: '#112233', plot: '#445566' } })
    const [bar] = scene.bars[0].rects
    const points: [number, number][] = [[2, 2], [Math.round(scene.plot.x) + 3, Math.round(scene.plot.y) + 3], [Math.round(bar.x) + 4, Math.round(bar.y + bar.height) - 4]]
    expect(pixels(sceneToSvg(scene), points)).toEqual({ size: [500, 300], at: [[0x11, 0x22, 0x33], [0x44, 0x55, 0x66], [0x4c, 0x78, 0xa8]] })
  })
})
