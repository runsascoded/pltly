/**
 * `pltly/react/svg`: the SVG backend, for `<Plot backend={SvgBackend}>` or on its own, and `pltly/react`'s hooks and
 * components that work with either backend. Kept out of `pltly/react`, so apps that only use plotly don't bundle
 * the backend. Nothing here, code or types, imports plotly.js, so an app that renders `<SvgBackend>` itself needn't
 * install it (`pnpm check-dist` checks); `pltly/react`'s types import plotly's, for `<Plot>`.
 */
export { SvgBackend, checkSvgProps, SVG_UNSUPPORTED_PROPS } from './SvgBackend'
export type { SvgBackendProps, SvgCheckedProps, SvgConfig } from './SvgBackend'
export type { CustomHoverHandlers, PlotBaseProps } from './plot-props'
export type { XRange, XRangeInput } from '../core/x-range'
export type { PlotTheme } from '../core/theme'
export type { ColorbarHoverEvent } from '../svg/colorbarHighlight'
export * from './useAggregation'
export * from './useMultiSeriesAggregation'
export * from './AggregationControl'
export * from './useContainerWidth'
export * from './useBreakpoints'
export * from './useMatchMedia'
export * from './useTheme'
export * from './useTraceHighlight'
export * from './useCustomHover'
export * from './HoverBox'
export * from './HoverDock'
export * from './useAlignedDualAxes'
export * from './useRepelLabels'
export * from './useLegendPin'
export * from './legendStyles'
export * from './LegendItem'
export * from './LegendRow'
export * from './usePlotAreaWidth'
export * from './SeriesIcon'
export * from './plot-toggles'
export * from './useNotes'
export * from './PlotNotes'
// (`<PlotDataTable>`, `useDataTable`: `pltly/react/datatable`, which charts load only when they show a table)
export * from './data-table-options'
export type { DataTableParts } from './PlotDataTable'
export { mergePlotLayouts } from './mergePlotLayouts'
