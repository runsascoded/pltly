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
import { activeHighlight, ColorbarLayer, HeatmapLoupe, HeatmapNode } from './HeatmapLayers.js';
import { useColorbarHighlight } from './useColorbarHighlight.js';
import { GlCanvas } from './GlCanvas.js';
import { constraintGroups, enforce } from './constraints.js';
import { layoutImages, resolveImages } from './images.js';
import { usePan } from './usePan.js';
import { ZoomLayer } from './ZoomLayer.js';
import { stripBent, stripTiers } from './strip.js';
/** `histogram` traces: their bins (shared bins, `histfunc` / `histnorm` / `cumulative`), drawn as bars. */
export const histogram = { name: 'histogram', binHistograms };
/** `heatmap` traces: the cells, their colors (`colorscale`, `zmin` / `zmax`) and colorbars, and a colorbar's
 *  highlight (`colorbar.highlight`; `<SvgPlot>` reads its hook when it mounts). */
export const heatmap = { name: 'heatmap', heatmapCalc, heatmapCell, heatmapImage, isValidZ, colorRange, colorScaleFunc, colorscaleOf, layoutColorbar, HeatmapNode, HeatmapLoupe, ColorbarLayer, activeHighlight, useColorbarHighlight };
/** `scattergl` traces, on a canvas over the plot (as plotly's WebGL layer); without it, they're drawn as SVG. */
export const scattergl = { name: 'scattergl', GlCanvas };
/** Axes whose scales keep a ratio (`scaleanchor` / `scaleratio`), in autorange and when dragged. */
export const scaleanchor = { name: 'scaleanchor', constraintGroups, enforce };
/** `layout.images`. */
export const images = { name: 'images', resolveImages, layoutImages };
/** Gestures that move the plot: a drag pans or zooms (`layout.dragmode`, `'zoom'` unless set), the wheel zooms
 *  (`scrollZoom`), one finger drags (`touch: 'drag'`) or two pan and pinch x (`touch: 'scrub'`), and a double-click
 *  or double tap resets. `<SvgPlot>` reads it when it mounts. */
export const pan = { name: 'pan', usePan, ZoomLayer };
/** `legend.placement: 'x'`: the legend as a strip over the plot, each item over its x (`legendx`), in tiers; or, with
 *  `legend.poles: 'bent'`, in rows, its pole bent across to its x. */
export const strip = { name: 'strip', stripTiers, stripBent };
