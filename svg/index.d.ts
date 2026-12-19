/**
 * SVG backend (experimental; `specs/svg-backend.md`): plotly-parity axis ticks, and a static
 * cartesian renderer (`layoutScene` → `Scene` → `<SvgPlot>`).
 */
export * from './ticks';
export { findExtremes, concatExtremes, getAutoRange, type Extreme, type Extremes, type FindExtremesOpts } from './autorange';
export { barCrossTraceCalc, type BarInput, type BarDatum, type BarMode } from './bars';
export * from './schema';
export * from './scene';
export * from './SvgPlot';
export * from './legend';
export * from './margins';
export * from './axisLabels';
export * from './measure';
export * from './dash';
export * from './hover';
export * from './hoverLabels';
export * from './HoverLayer';
