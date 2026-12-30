/**
 * `pltly/svg/modules`: what the SVG backend draws only when it's given it, so apps that don't use it don't bundle it.
 * Pass the ones a figure needs in `modules` (`<SvgPlot>`, `<SvgBackend>`, `<Plot backend={SvgBackend}>`, `layoutScene`):
 *
 * ```tsx
 * import { heatmap } from 'pltly/svg/modules'
 * <SvgBackend data={[{ type: 'heatmap', z }]} modules={[heatmap]} />
 * ```
 *
 * A figure that needs one it wasn't given throws `UnsupportedFeatureError` naming the import (`strict: false`: a
 * warning, and it's left out; `scattergl` traces are drawn as SVG). Scatter and bar traces, shapes, annotations,
 * legends and hover need none. Without `pan`, dragging, the wheel and pinching don't move the plot; a plot that asks
 * for them (`layout.dragmode` `'pan'` / `'zoom'`, `scrollZoom`, `touch: 'drag'`, on an axis without `fixedrange`) is
 * reported the same way.
 */
import { binHistograms } from './histogram.js';
import { heatmapCalc, heatmapCell, heatmapImage, isValidZ } from './heatmap.js';
import { colorRange, colorScaleFunc, colorscaleOf } from './colorscale.js';
import { layoutColorbar } from './colorbar.js';
import { activeHighlight, ColorbarLayer, HeatmapLoupe } from './HeatmapLayers.js';
import { useColorbarHighlight } from './useColorbarHighlight.js';
import { GlCanvas } from './GlCanvas.js';
import { constraintGroups, enforce } from './constraints.js';
import { layoutImages, resolveImages } from './images.js';
import { usePan } from './usePan.js';
import { ZoomLayer } from './ZoomLayer.js';
import { stripBent, stripTiers } from './strip.js';
/** `histogram` traces: their bins (shared bins, `histfunc` / `histnorm` / `cumulative`), drawn as bars. */
export declare const histogram: {
    readonly name: "histogram";
    readonly binHistograms: typeof binHistograms;
};
/** `heatmap` traces: the cells, their colors (`colorscale`, `zmin` / `zmax`) and colorbars, and a colorbar's
 *  highlight (`colorbar.highlight`; `<SvgPlot>` reads its hook when it mounts). */
export declare const heatmap: {
    readonly name: "heatmap";
    readonly heatmapCalc: typeof heatmapCalc;
    readonly heatmapCell: typeof heatmapCell;
    readonly heatmapImage: typeof heatmapImage;
    readonly isValidZ: typeof isValidZ;
    readonly colorRange: typeof colorRange;
    readonly colorScaleFunc: typeof colorScaleFunc;
    readonly colorscaleOf: typeof colorscaleOf;
    readonly layoutColorbar: typeof layoutColorbar;
    readonly HeatmapNode: import("react").NamedExoticComponent<{
        mark: import("./scene.js").HeatmapMark;
        area: {
            x: number;
            y: number;
            width: number;
            height: number;
        };
        clip?: string;
        standalone?: boolean;
        fade?: {
            range: [number, number];
            opacity: number;
        };
    }>;
    readonly HeatmapLoupe: typeof HeatmapLoupe;
    readonly ColorbarLayer: typeof ColorbarLayer;
    readonly activeHighlight: typeof activeHighlight;
    readonly useColorbarHighlight: typeof useColorbarHighlight;
};
/** `scattergl` traces, on a canvas over the plot (as plotly's WebGL layer); without it, they're drawn as SVG. */
export declare const scattergl: {
    readonly name: "scattergl";
    readonly GlCanvas: typeof GlCanvas;
};
/** Axes whose scales keep a ratio (`scaleanchor` / `scaleratio`), in autorange and when dragged. */
export declare const scaleanchor: {
    readonly name: "scaleanchor";
    readonly constraintGroups: typeof constraintGroups;
    readonly enforce: typeof enforce;
};
/** `layout.images`. */
export declare const images: {
    readonly name: "images";
    readonly resolveImages: typeof resolveImages;
    readonly layoutImages: typeof layoutImages;
};
/** Gestures that move the plot: a drag pans or zooms (`layout.dragmode`, `'zoom'` unless set), the wheel zooms
 *  (`scrollZoom`), one finger drags (`touch: 'drag'`) or two pan and pinch x (`touch: 'scrub'`), and a double-click
 *  or double tap resets. `<SvgPlot>` reads it when it mounts. */
export declare const pan: {
    readonly name: "pan";
    readonly usePan: typeof usePan;
    readonly ZoomLayer: typeof ZoomLayer;
};
/** `legend.placement: 'x'`: the legend as a strip over the plot, each item over its x (`legendx`), in tiers; or, with
 *  `legend.poles: 'bent'`, in rows, its pole bent across to its x. */
export declare const strip: {
    readonly name: "strip";
    readonly stripTiers: typeof stripTiers;
    readonly stripBent: typeof stripBent;
};
export type HistogramModule = typeof histogram;
export type HeatmapModule = typeof heatmap;
export type ScatterglModule = typeof scattergl;
export type ScaleanchorModule = typeof scaleanchor;
export type ImagesModule = typeof images;
export type PanModule = typeof pan;
export type StripModule = typeof strip;
export type SvgModule = HistogramModule | HeatmapModule | ScatterglModule | ScaleanchorModule | ImagesModule | PanModule | StripModule;
export type SvgModuleName = SvgModule['name'];
