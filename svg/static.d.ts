import type { Scene } from './scene.js';
export interface SceneToSvgOpts {
    /** Prefix for the document's `id`s (clip paths, patterns), to put more than one chart in a page. */
    idPrefix?: string;
}
/**
 * `scene` as an SVG document, for a file or a rasterizer such as resvg. Lay it out with `themeColors` (`{}` for
 * plotly's colors), since few renderers outside browsers have CSS variables, and with a `measureText` of the fonts
 * it will be drawn in (`fontMeasureText`).
 */
export declare function sceneToSvg(scene: Scene, { idPrefix }?: SceneToSvgOpts): string;
