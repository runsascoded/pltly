/**
 * SVG backend (experimental; `specs/svg-backend.md`): plotly-parity axis ticks, and a static
 * cartesian renderer (`layoutScene` → `Scene` → `<SvgPlot>`).
 */
export * from './ticks';
export { findExtremes, concatExtremes, getAutoRange } from './autorange';
export { barText } from './barText';
export { barCrossTraceCalc } from './bars';
export * from './schema';
export * from './scene';
export * from './SvgPlot';
export * from './legend';
export * from './margins';
export * from './axisLabels';
export * from './measure';
export { LINE_SPACING, lineRuns, measureLine, plainText, splitLines, templateString } from './text';
export * from './dash';
export * from './hover';
export * from './hoverLabels';
export * from './HoverLayer';
