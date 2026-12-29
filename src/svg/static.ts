/** `pltly/svg/static`: a `Scene` as an SVG document, on a server or in a Worker, and a figure as an image in a
 *  browser (`toImage`). Its own entry point, so that pages drawing with `pltly/svg` don't bundle `react-dom/server`
 *  (import it when exporting: `await import('pltly/svg/static')`). */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { MeasureText } from './legend'
import type { LegendItemRenderer } from './LegendLayer'
import { canvasMeasureText } from '../core/measure'
import { layoutScene, moduleOf, type Scene, type ThemeColors } from './scene'
import type { SvgModule } from './modules'
import type { Layout, Trace } from './schema'
import { SceneSvg } from './SvgPlot'

export interface SceneToSvgOpts {
  /** Prefix for the document's `id`s (clip paths, patterns), to put more than one chart in a page. */
  idPrefix?: string
  /** Draws the scene's custom legend items (laid out with `legendItemSize`), each as when nothing is hovered or
   *  pinned. */
  legendItem?: Pick<LegendItemRenderer, 'render'>
  /** The modules the scene was laid out with (`pltly/svg/modules`): a heatmap's needs `heatmap` to draw */
  modules?: readonly SvgModule[]
}

/**
 * `scene` as an SVG document, for a file or a rasterizer such as resvg. Lay it out with `themeColors` (`{}` for
 * plotly's colors), since few renderers outside browsers have CSS variables, and with a `measureText` of the fonts
 * it will be drawn in (`fontMeasureText`).
 */
export function sceneToSvg(scene: Scene, { idPrefix, legendItem, modules }: SceneToSvgOpts = {}): string {
  const legend = legendItem && { renderItem: legendItem.render }
  return renderToStaticMarkup(createElement(SceneSvg, { scene, standalone: true, legend, heatmap: moduleOf(modules, 'heatmap') }), { identifierPrefix: idPrefix })
}

export interface ToImageOpts {
  /** Default `'png'`. `'svg'` is the document `sceneToSvg` makes. */
  format?: 'png' | 'jpeg' | 'webp' | 'svg'
  /** Default: the layout's (`figureOf`'s: the plot's on screen), else plotly's 700 × 450. */
  width?: number
  height?: number
  /** Image pixels per layout px, for rasters (default 1). */
  scale?: number
  /** Default: canvas `measureText`. */
  measureText?: MeasureText
  /** Default `true`: unsupported attributes throw. */
  strict?: boolean
}

/**
 * `figure` as an image's data URL: plotly's `Plotly.toImage`, for the SVG renderer, in a browser. `figureOf(el)` gives
 * a plot's figure (with its custom legend items, if any), as plotly's `{ data: gd.data, layout: gd.layout }` do; change
 * its layout first to add a title, a background, etc. Laid out at `width` × `height`, with `figure.themeColors` for what the layout leaves unset (an
 * image has no CSS; default plotly's colors). Rasters go through an `<img>` and a canvas, which, as with plotly, draws
 * text in fonts installed in the browser, not web fonts the page loaded.
 */
export async function toImage(figure: { data: readonly Trace[], layout?: Layout, themeColors?: ThemeColors, legendItem?: LegendItemRenderer, modules?: readonly SvgModule[] }, opts: ToImageOpts = {}): Promise<string> {
  const { format = 'png', scale = 1, strict = true } = opts
  const layout = figure.layout ?? {}
  const width = opts.width ?? layout.width ?? 700
  const height = opts.height ?? layout.height ?? 450
  const scene = layoutScene(figure.data, { ...layout, width, height }, {
    width, height, strict, measureText: opts.measureText ?? canvasMeasureText, themeColors: figure.themeColors ?? {},
    legendItemSize: figure.legendItem?.size, modules: figure.modules,
  })
  const svg = `data:image/svg+xml,${encodeURIComponent(sceneToSvg(scene, { legendItem: figure.legendItem, modules: figure.modules }))}`
  if (format === 'svg') return svg
  const img = new Image()
  img.src = svg
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('toImage: no canvas 2d context')
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL(`image/${format}`)
}
