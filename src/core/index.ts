/**
 * Core algorithms for data aggregation.
 * Framework-agnostic - no React/Plotly dependencies.
 */

export * from './aggregate'
export * from './rolling'
export * from './windows'
export * from './gaps'
export * from './modes'
export * from './flatten'
export * from './plot-modes'
export * from './series-icons'
export * from './fmt'
export * from './colorway'
export * from './interest'
export * from './notes'
export * from './x-range'
// (`figureTable`, `toCsv`, `csvFileName`, `formatCell`: `pltly/core/table`, which charts load only when they show a
// table or a hover dock)
export { cellKey, pointX, type TableCell, type TableLayout, type TableTrace } from './table-row'
export type { CsvOpts, DataTable, FigureTableOpts } from './table'
export * from './means'
