import type { MeasureText } from './legend.js';
import type { LegendItemRenderer } from './LegendLayer.js';
import { type Scene, type ThemeColors } from './scene.js';
import type { SvgModule } from './modules.js';
import type { Layout, Trace } from './schema.js';
export interface SceneToSvgOpts {
    /** Prefix for the document's `id`s (clip paths, patterns), to put more than one chart in a page. */
    idPrefix?: string;
    /** Draws the scene's custom legend items (laid out with `legendItemSize`), each as when nothing is hovered or
     *  pinned. */
    legendItem?: Pick<LegendItemRenderer, 'render'>;
    /** The modules the scene was laid out with (`pltly/svg/modules`): a heatmap's needs `heatmap` to draw */
    modules?: readonly SvgModule[];
}
/**
 * `scene` as an SVG document, for a file or a rasterizer such as resvg. Lay it out with `themeColors` (`{}` for
 * plotly's colors), since few renderers outside browsers have CSS variables, and with a `measureText` of the fonts
 * it will be drawn in (`fontMeasureText`).
 */
export declare function sceneToSvg(scene: Scene, { idPrefix, legendItem, modules }?: SceneToSvgOpts): string;
export interface ToImageOpts {
    /** Default `'png'`. `'svg'` is the document `sceneToSvg` makes. */
    format?: 'png' | 'jpeg' | 'webp' | 'svg';
    /** Default: the layout's (`figureOf`'s: the plot's on screen), else plotly's 700 × 450. */
    width?: number;
    height?: number;
    /** Image pixels per layout px, for rasters (default 1). */
    scale?: number;
    /** Default: canvas `measureText`. */
    measureText?: MeasureText;
    /** Default `true`: unsupported attributes throw. */
    strict?: boolean;
}
/**
 * `figure` as an image's data URL: plotly's `Plotly.toImage`, for the SVG renderer, in a browser. `figureOf(el)` gives
 * a plot's figure (with its custom legend items, if any), as plotly's `{ data: gd.data, layout: gd.layout }` do; change
 * its layout first to add a title, a background, etc. Laid out at `width` × `height`, with `figure.themeColors` for what the layout leaves unset (an
 * image has no CSS; default plotly's colors). Rasters go through an `<img>` and a canvas, which, as with plotly, draws
 * text in fonts installed in the browser, not web fonts the page loaded.
 */
export declare function toImage(figure: {
    data: readonly Trace[];
    layout?: Layout;
    themeColors?: ThemeColors;
    legendItem?: LegendItemRenderer;
    modules?: readonly SvgModule[];
}, opts?: ToImageOpts): Promise<string>;
