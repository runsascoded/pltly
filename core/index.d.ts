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
export { cellKey, pointX, type TableCell, type TableLayout, type TableTrace } from './table-row.js';
export type { CsvOpts, DataTable, FigureTableOpts } from './table.js';
export * from './means.js';
