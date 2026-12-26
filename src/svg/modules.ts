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
 * legends and hover need none.
 */
import { binHistograms } from './histogram'
import { heatmapCalc, heatmapCell, heatmapImage, isValidZ } from './heatmap'
import { colorRange, colorScaleFunc, colorscaleOf } from './colorscale'
import { layoutColorbar } from './colorbar'
import { GlCanvas } from './GlCanvas'
import { constraintGroups, enforce } from './constraints'
import { layoutImages, resolveImages } from './images'

/** `histogram` traces: their bins (shared bins, `histfunc` / `histnorm` / `cumulative`), drawn as bars. */
export const histogram = { name: 'histogram', binHistograms } as const
/** `heatmap` traces: the cells, their colors (`colorscale`, `zmin` / `zmax`) and colorbars. */
export const heatmap = { name: 'heatmap', heatmapCalc, heatmapCell, heatmapImage, isValidZ, colorRange, colorScaleFunc, colorscaleOf, layoutColorbar } as const
/** `scattergl` traces, on a canvas over the plot (as plotly's WebGL layer); without it, they're drawn as SVG. */
export const scattergl = { name: 'scattergl', GlCanvas } as const
/** Axes whose scales keep a ratio (`scaleanchor` / `scaleratio`), in autorange and when dragged. */
export const scaleanchor = { name: 'scaleanchor', constraintGroups, enforce } as const
/** `layout.images`. */
export const images = { name: 'images', resolveImages, layoutImages } as const

export type HistogramModule = typeof histogram
export type HeatmapModule = typeof heatmap
export type ScatterglModule = typeof scattergl
export type ScaleanchorModule = typeof scaleanchor
export type ImagesModule = typeof images
export type SvgModule = HistogramModule | HeatmapModule | ScatterglModule | ScaleanchorModule | ImagesModule
export type SvgModuleName = SvgModule['name']
