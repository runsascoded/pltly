/**
 * Core algorithms for data aggregation.
 * Framework-agnostic - no React/Plotly dependencies.
 */
export * from './aggregate.js';
export * from './rolling.js';
export * from './windows.js';
export * from './gaps.js';
export * from './modes.js';
export * from './flatten.js';
export * from './plot-modes.js';
export * from './series-icons.js';
export * from './fmt.js';
export * from './colorway.js';
export * from './interest.js';
export * from './notes.js';
export * from './x-range.js';
// (`figureTable`, `toCsv`, `csvFileName`, `formatCell`: `pltly/core/table`, which charts load only when they show a
// table or a hover dock)
export { cellKey, pointX } from './table-row.js';
export * from './means.js';
