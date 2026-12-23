/**
 * SVG backend (experimental; `specs/svg-backend.md`): plotly-parity axis ticks, and a static
 * cartesian renderer (`layoutScene` → `Scene` → `<SvgPlot>`).
 */

export * from './ticks'
export { findExtremes, concatExtremes, getAutoRange, type Extreme, type Extremes, type FindExtremesOpts } from './autorange'
export { barText, type BarText, type BarTextArgs, type BarTextFont } from './barText'
export { barCrossTraceCalc, type BarInput, type BarDatum, type BarMode } from './bars'
export type { AnnotationScene } from './annotations'
export type { AnnotationEvent, AnnotationHandlers } from './AnnotationLayer'
export type { ShapeScene } from './shapes'
export * from './schema'
export * from './scene'
export * from './SvgPlot'
export { figureOf, SVG_PLOT_CLASS, type Figure } from './figure'
export { dragAxes, dragMode, ms2DateTime, panRange, relayoutUpdate, zoomBox, zoomRange, zoomRanges, MINDRAG, MINZOOM, type DoubleClick, type ZoomBox } from './pan'
export type { RelayoutUpdate, ZoomDrag } from './usePan'
export * from './legend'
export * from './margins'
export * from './axisLabels'
export * from './measure'
export * from './fontMeasure'
export { LINE_SPACING, lineRuns, measureLine, plainText, splitLines, templateString, type TextRun } from './text'
export * from './dash'
export * from './hover'
export * from './hoverLabels'
export * from './HoverLayer'
