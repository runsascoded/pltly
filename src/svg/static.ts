/** `pltly/svg/static`: a `Scene` as an SVG document, on a server or in a Worker. Its own entry point, so that pages
 *  drawing with `pltly/svg` don't bundle `react-dom/server`. */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Scene } from './scene'
import { SceneSvg } from './SvgPlot'

export interface SceneToSvgOpts {
  /** Prefix for the document's `id`s (clip paths, patterns), to put more than one chart in a page. */
  idPrefix?: string
}

/**
 * `scene` as an SVG document, for a file or a rasterizer such as resvg. Lay it out with `themeColors` (`{}` for
 * plotly's colors), since few renderers outside browsers have CSS variables, and with a `measureText` of the fonts
 * it will be drawn in (`fontMeasureText`).
 */
export function sceneToSvg(scene: Scene, { idPrefix }: SceneToSvgOpts = {}): string {
  return renderToStaticMarkup(createElement(SceneSvg, { scene, standalone: true }), { identifierPrefix: idPrefix })
}
