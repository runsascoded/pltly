/**
 * SVG backend (experimental; `specs/svg-backend.md`): plotly-parity axis ticks, and a static
 * cartesian renderer (`layoutScene` → `Scene` → `<SvgPlot>`).
 */
export * from './ticks.js';
export { findExtremes, concatExtremes, getAutoRange, type Extreme, type Extremes, type FindExtremesOpts } from './autorange.js';
export { barText, type BarText, type BarTextArgs, type BarTextFont } from './barText.js';
export { barCrossTraceCalc, type BarInput, type BarDatum, type BarMode } from './bars.js';
export { groupMeanCalc, groupMeans, positionMeans, trailingGroupMeans, trailingMeans, type FigureGroupMeans, type GroupMeanCalc, type GroupMeansOpts, type GroupMeanTrace, type MeanSegment, type MeanSeries, type PositionMean } from './groupMeans.js';
export { barStacks, stackTotalBox, type BarStack, type StackTotalScene, type StackTrace } from './stackTotals.js';
export type { AnnotationScene } from './annotations.js';
export type { AnnotationEvent, AnnotationHandlers } from './AnnotationLayer.js';
export type { LegendItemRenderer, LegendItemState } from './LegendLayer.js';
export { alignIcon, eyeIcon, LEGEND_BUTTON_SIZE, type LegendButton, type LegendButtons, type LegendButtonState } from './legendButtons.js';
export type { ShapeScene } from './shapes.js';
export { colorbarHighlight, highlightCount, highlightMatch, highlightRange, yOfZ, zAtY, DEFAULT_HIGHLIGHT_BAND, type ColorbarHighlight, type ColorbarHighlightMode, type ColorbarHoverEvent } from './colorbarHighlight.js';
export type { ColorbarActive, ColorbarRenderOpts } from './useColorbarHighlight.js';
export type { ErrorFallback } from './PlotErrorBoundary.js';
export * from './schema.js';
export * from './scene.js';
export * from './SvgPlot.js';
export { sameCell, sameCells, samePoints, type CellRef, type CellsShown, type PointRef } from '../interaction/cells.js';
export { normalPicks, pickWith, sameBand, samePicks, type HeatmapBand, type HeatmapPicks, type PickHow } from './picks.js';
export { figureOf, SVG_PLOT_CLASS, type Figure } from './figure.js';
export { stackOpts, stackTraces, type GroupNorm, type StackGaps, type StackOpts, type Stacked } from './stack.js';
export { MARKER_SYMBOLS, symbolPath, type MarkerSymbol } from './symbols.js';
export { dragAxes, dragMode } from './movable.js';
export { ms2DateTime, panRange, relayoutUpdate, zoomBox, zoomRange, zoomRanges, MINDRAG, MINZOOM, type DoubleClick, type ZoomBox } from './pan.js';
export type { RelayoutUpdate, ZoomDrag } from './usePan.js';
export type { XRange, XRangeInput } from '../core/x-range.js';
export * from './legend.js';
export * from './margins.js';
export * from './axisLabels.js';
export * from '../core/measure.js';
export * from './fontMeasure.js';
export { LINE_SPACING, convertEntities, lineRuns, measureLine, plainText, splitLines, templateString, type TextRun } from './text.js';
export * from './dash.js';
export * from './hover.js';
export * from './hoverLabels.js';
export * from './HoverLayer.js';
