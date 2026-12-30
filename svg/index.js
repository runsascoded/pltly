/**
 * SVG backend (experimental; `specs/svg-backend.md`): plotly-parity axis ticks, and a static
 * cartesian renderer (`layoutScene` → `Scene` → `<SvgPlot>`).
 */
export * from './ticks.js';
export { findExtremes, concatExtremes, getAutoRange } from './autorange.js';
export { barText } from './barText.js';
export { barCrossTraceCalc } from './bars.js';
export { groupMeanCalc, groupMeans, positionMeans, trailingGroupMeans, trailingMeans } from './groupMeans.js';
export { barStacks, stackTotalBox } from './stackTotals.js';
export { alignIcon, eyeIcon, LEGEND_BUTTON_SIZE } from './legendButtons.js';
export { colorbarHighlight, highlightCount, highlightMatch, highlightRange, yOfZ, zAtY, DEFAULT_HIGHLIGHT_BAND } from './colorbarHighlight.js';
export * from './schema.js';
export * from './scene.js';
export * from './SvgPlot.js';
export { sameCell, sameCells, samePoints } from '../interaction/cells.js';
export { normalPicks, pickWith, sameBand, samePicks } from './picks.js';
export { figureOf, SVG_PLOT_CLASS } from './figure.js';
export { stackOpts, stackTraces } from './stack.js';
export { MARKER_SYMBOLS, symbolPath } from './symbols.js';
export { dragAxes, dragMode } from './movable.js';
export { ms2DateTime, panRange, relayoutUpdate, zoomBox, zoomRange, zoomRanges, MINDRAG, MINZOOM } from './pan.js';
export * from './legend.js';
export * from './margins.js';
export * from './axisLabels.js';
export * from '../core/measure.js';
export * from './fontMeasure.js';
export { LINE_SPACING, convertEntities, lineRuns, measureLine, plainText, splitLines, templateString } from './text.js';
export * from './dash.js';
export * from './hover.js';
export * from './hoverLabels.js';
export * from './HoverLayer.js';
