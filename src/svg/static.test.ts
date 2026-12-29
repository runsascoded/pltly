import { readFileSync } from 'node:fs'
import { heatmap, scattergl } from './modules'
import { fileURLToPath } from 'node:url'
import { Resvg } from '@resvg/resvg-js'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { fontMeasureText } from './fontMeasure'
import type { LegendEntry } from './legend'
import { layoutScene, type LayoutSceneOpts } from './scene'
import { UnsupportedFeatureError, type Layout, type Trace } from './schema'
import { sceneToSvg, toImage } from './static'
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
    expect(root(sceneToSvg(sceneOf()))).toBe('<svg xmlns="http://www.w3.org/2000/svg" class="pltly-svg" width="500" height="300" viewBox="0 0 500 300" font-family="Inter" text-rendering="geometricPrecision" overflow="visible">')
    expect(root(renderToStaticMarkup(createElement(SceneSvg, { scene: sceneOf() })))).toBe('<svg class="pltly-svg" width="500" height="300" viewBox="0 0 500 300" font-family="Inter" text-rendering="geometricPrecision" style="display:block;overflow:visible">')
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
  it("custom legend items: `legendItem.render` in each item's box, else nothing", () => {
    const scene = sceneOf({ legendItemSize: () => ({ width: 30, height: 12 }) })
    const render = (e: LegendEntry) => createElement('rect', { 'data-chip': e.name, width: 30, height: 12, fill: e.color })
    /** Each custom item: its translate, and what's in it. */
    const customs = (svg: string) => Array.from(svg.matchAll(/<g class="pltly-legend-custom" transform="translate\(([^)]*)\)">(.*?)<\/g>/g), m => [m[1], m[2]])
    const at = scene.legend!.items.map(i => `${i.custom!.x},${i.custom!.y}`)
    // (stacked bars: plotly's legend runs `'reversed'`)
    expect(customs(sceneToSvg(scene, { legendItem: { render } }))).toEqual([
      [at[0], '<rect data-chip="Line" width="30" height="12" fill="#54a24b"></rect>'],
      [at[1], '<rect data-chip="Striped" width="30" height="12" fill="#f58518"></rect>'],
      [at[2], '<rect data-chip="Solid" width="30" height="12" fill="#4c78a8"></rect>'],
    ])
    expect(customs(sceneToSvg(scene))).toEqual(at.map(a => [a, '']))
  })

  it('`scattergl`: as SVG, at the trace opacity times the markers\' (a canvas in a page)', () => {
    const gl: Trace[] = [{ type: 'scattergl', mode: 'markers', x: [1, 2, 3], y: [3, 1, 2], opacity: 0.8, marker: { size: 10, opacity: 0.5, color: '#4c78a8' } }]
    const scene = layoutScene(gl, { margin: { l: 50, r: 50, t: 50, b: 50 } }, { width: 500, height: 300, measureText, modules: [scattergl] })
    const { points } = scene.scatters[0].markers!
    /** The gl layer's element and contents (its one trace group's `</g>` ends it; the clip id is `<clip>`). */
    const glLayer = (svg: string) => Array.from(svg.matchAll(/<g class="pltly-gl">(.*?<\/g>)<\/g>|<foreignObject class="pltly-gl"[^>]*>(.*?)<\/foreignObject>/g), m => [m[1] ? 'g' : 'foreignObject', (m[1] ?? m[2]).replace(/#pltly-clip-\w+-/g, '#<clip>-')])
    expect(glLayer(sceneToSvg(scene))).toEqual([['g', [
      '<g class="pltly-scatter" data-trace="0" clip-path="url(#<clip>-xy)">',
      ...points.map(p => `<circle cx="${p.x}" cy="${p.y}" r="5" class="pltly-marker" fill="#4c78a8" opacity="0.4"></circle>`),
      '</g>',
    ].join('')]])
    expect(glLayer(renderToStaticMarkup(createElement(SceneSvg, { scene, glCanvas: scattergl.GlCanvas })))).toEqual([['foreignObject', '<canvas data-traces="0" style="display:block;width:500px;height:300px;pointer-events:none"></canvas>']])
  })

  it("a heatmap: drawn with the `heatmap` module the scene was laid out with (`modules`); without it, an error naming the import", () => {
    const heat: Trace[] = [{ type: 'heatmap', z: [[1, 2], [3, 4]], colorscale: [[0, '#000000'], [1, '#ffffff']] }]
    const scene = layoutScene(heat, { margin: { l: 50, r: 50, t: 50, b: 50 } }, { width: 500, height: 300, measureText, modules: [heatmap] })
    /** The heatmap's cells (`[x, y, fill]`) and the colorbar's classes */
    const drawn = (svg: string) => ({
      cells: Array.from(svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="[\d.]+" height="[\d.]+" fill="(rgba\([\d,]+\))"><\/rect>/g), m => [+m[1], +m[2], m[3]]),
      colorbar: Array.from(svg.matchAll(/<(?:g|rect|text) class="(pltly-c[\w-]*)"/g), m => m[1]),
    })
    expect(drawn(sceneToSvg(scene, { modules: [heatmap] }))).toEqual({
      cells: [[50, 150, 'rgba(0,0,0,1)'], [236, 150, 'rgba(85,85,85,1)'], [50, 50, 'rgba(170,170,170,1)'], [236, 50, 'rgba(255,255,255,1)']],
      colorbar: ['pltly-colorbar', 'pltly-cbbg', 'pltly-cbfill', 'pltly-cbaxis', 'pltly-cboutline'],
    })
    expect(() => sceneToSvg(scene)).toThrow(new UnsupportedFeatureError('heatmap', "needs `heatmap` from 'pltly/svg/modules', in `modules`"))
  })
})

describe('toImage', () => {
  const svgOf = (url: string) => {
    const prefix = 'data:image/svg+xml,'
    if (!url.startsWith(prefix)) throw new Error(url.slice(0, 40))
    return decodeURIComponent(url.slice(prefix.length))
  }
  const expected = (w: number, h: number, l: Layout = layout, themeColors: LayoutSceneOpts['themeColors'] = {}) =>
    sceneToSvg(layoutScene(data, { ...l, width: w, height: h }, { width: w, height: h, measureText, themeColors }))

  it("`'svg'`: `sceneToSvg` at the given size, else the layout's, else plotly's 700 × 450; `themeColors` for unset colors", async () => {
    const themeColors = { paper: '#111', text: '#ddd' }
    expect([
      svgOf(await toImage({ data, layout, themeColors }, { format: 'svg', width: 400, height: 250, measureText })) === expected(400, 250, layout, themeColors),
      svgOf(await toImage({ data, layout: { ...layout, width: 520, height: 320 } }, { format: 'svg', measureText })) === expected(520, 320, { ...layout, width: 520, height: 320 }),
      svgOf(await toImage({ data, layout }, { format: 'svg', measureText })) === expected(700, 450),
    ]).toEqual([true, true, true])
  })

  it('a `<span style>` title, as ctbk exports one', async () => {
    const title = { text: 'Rides<br><span style="font-size: 15px; color: #666">ctbk.dev</span>', font: { size: 24, color: '#222' } }
    const svg = svgOf(await toImage({ data, layout: { ...layout, title } }, { format: 'svg', width: 600, height: 400, measureText }))
    expect(svg.match(/<text class="pltly-title"[^>]*>.*?<\/text>/)![0].replace(/ (x|y)="[\d.]+"/g, '')).toBe(
      '<text class="pltly-title" dy="0em" text-anchor="middle" font-size="24" fill="#222" font-family="Inter" style="white-space:pre">'
      + '<tspan class="line" dy="0em">Rides</tspan><tspan class="line" dy="1.3em"><tspan font-size="15" fill="#666">ctbk.dev</tspan></tspan></text>',
    )
  })
})
