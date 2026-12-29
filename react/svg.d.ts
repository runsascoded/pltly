/**
 * `pltly/react/svg`: the SVG backend, for `<Plot backend={SvgBackend}>` or on its own, and `pltly/react`'s hooks and
 * components that work with either backend. Kept out of `pltly/react`, so apps that only use plotly don't bundle
 * the backend. Nothing here, code or types, imports plotly.js, so an app that renders `<SvgBackend>` itself needn't
 * install it (`pnpm check-dist` checks); `pltly/react`'s types import plotly's, for `<Plot>`.
 */
export { SvgBackend, checkSvgProps, SVG_UNSUPPORTED_PROPS } from './SvgBackend.js';
export type { SvgBackendProps, SvgCheckedProps, SvgConfig } from './SvgBackend.js';
export type { CustomHoverHandlers, PlotBaseProps } from './plot-props.js';
export type { XRange, XRangeInput } from '../core/x-range.js';
export type { PlotTheme } from '../core/theme.js';
export type { ColorbarHoverEvent } from '../svg/colorbarHighlight.js';
export * from './useAggregation.js';
export * from './useMultiSeriesAggregation.js';
export * from './AggregationControl.js';
export * from './useContainerWidth.js';
export * from './useBreakpoints.js';
export * from './useMatchMedia.js';
export * from './useTheme.js';
export * from './useTraceHighlight.js';
export * from './useCustomHover.js';
export * from './HoverBox.js';
export * from './HoverDock.js';
export * from './useAlignedDualAxes.js';
export * from './useRepelLabels.js';
export * from './useLegendPin.js';
export * from './legendStyles.js';
export * from './LegendItem.js';
export * from './LegendRow.js';
export * from './usePlotAreaWidth.js';
export * from './SeriesIcon.js';
export * from './plot-toggles.js';
export * from './useNotes.js';
export * from './PlotNotes.js';
export * from './data-table-options.js';
export type { DataTableParts } from './PlotDataTable.js';
export { mergePlotLayouts } from './mergePlotLayouts.js';
