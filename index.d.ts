/**
 * pltly - Plotly.js toolkit with mobile support, themes, legend interactions, label placement, and aggregation
 *
 * @example
 * ```typescript
 * import { useAggregation, buildTraces, generateStepWindows } from 'pltly'
 *
 * const { aggregated, smoothed, window } = useAggregation({
 *   data: myData,
 *   getX: d => d.step,
 *   metrics: ['error'],
 *   getValue: d => d.error,
 *   containerWidth: 800,
 *   windows: generateStepWindows(10000),
 * })
 *
 * const traces = buildTraces({
 *   data: aggregated,
 *   smoothed,
 *   traces: [{ metric: 'error', name: 'Error', color: 'red' }],
 * })
 * ```
 */
export { aggregate, type AggregateOptions, type AggregatedPoint, type MetricStats, } from './core/aggregate.js';
export { rolling, rollingRaw, type RollingOptions, type RollingRawOptions, type SmoothedPoint, type SmoothedMetric, } from './core/rolling.js';
export { TIME_WINDOWS, generateStepWindows, findOptimalWindow, getValidWindows, type WindowConfig, } from './core/windows.js';
export { detectGaps, splitAtGaps, } from './core/gaps.js';
export { flattenPoint, flattenAll, flattenDatePoint, flattenDateAll, unflattenPoint, unflattenAll, type FlatAggregatedPoint, type FlatDateAggregatedPoint, } from './core/flatten.js';
export { aggregateDate, aggregateLinear, rollingDate, rollingLinear, getDefaultWindows, type XAxisMode, type DateAggregateOptions, type DateAggregatedPoint, type DateRollingOptions, type DateSmoothedPoint, type LinearAggregateOptions, type LinearAggregatedPoint, type LinearRollingOptions, type LinearSmoothedPoint, } from './core/modes.js';
export { modeParam, resolveMode, valueParam, labelParam, labelModes, labelOptions, LABEL_MODES, resolveLabels, legendModeParam, FADE_OPACITY, type PlotMode, type ValueMode, type PctOf, type LabelMode, type LabelOff, type LabelOption, type LegendMode, type UrlCodec, } from './core/plot-modes.js';
export { iconShapes, iconSvg, type IconColors, type IconShow, } from './core/series-icons.js';
export { fmtNum, fmtPct, } from './core/fmt.js';
export type { TableCell, TableTrace, TableLayout, } from './core/table-row.js';
export type { CsvOpts, DataTable, FigureTableOpts, } from './core/table.js';
export { MEAN_MODES, meanParam, resolveMeanMode, meanLabel, meanWindow, seriesMeans, meanLine, type MeanMode, type SeriesValues, } from './core/means.js';
export { useAggregation, useDateAggregation, useLinearAggregation, type UseAggregationOptions, type UseAggregationResult, type UseDateAggregationOptions, type UseDateAggregationResult, type UseLinearAggregationOptions, type UseLinearAggregationResult, type DateAggregatedPoint as ReactDateAggregatedPoint, type DateSmoothedPoint as ReactDateSmoothedPoint, } from './react/useAggregation.js';
export { useMultiSeriesAggregation, type SeriesData, type UseMultiSeriesAggregationOptions, type SeriesAggregatedData, type UseMultiSeriesAggregationResult, } from './react/useMultiSeriesAggregation.js';
export { AggregationControl, type AggregationControlProps, } from './react/AggregationControl.js';
export { buildTraces, type TraceConfig, type BuildTracesOptions, type PlotlyTrace, } from './plotly/traces.js';
export { getResponsiveTicks, createLayout, type ResponsiveTicksOptions, type CreateLayoutOptions, } from './plotly/layout.js';
export { lerp, narrowYearTicks, responsiveMargins, } from './plotly/responsive.js';
export { fadeColor, lightenColor, type FadeOptions, } from './plotly/fade.js';
export { themedLayout, themedHoverLabel, DARK_THEME, LIGHT_THEME, type PlotTheme, } from './plotly/theme.js';
export { defaultHovermode, traceColors, withHoverColors, withHoverLabelDefaults, TRACE_BGCOLOR, type DefaultHovermode, } from './plotly/hover-defaults.js';
export { stackTraceorder, withStackTraceorder, type StackOrderTrace, type StackOrderLayout, } from './plotly/stack-order.js';
export { repelLabels, repelToAnnotations, } from './plotly/repel.js';
export { type RepelPoint, type RepelObstacle, type RepelOptions, type RepelOffset, type RepelPlacement, type RepelLayout, } from './plotly/repel-types.js';
export { getSeriesLineProps, type SeriesStrategy, type HslConfig, type SeriesStyleConfig, type LineProps, } from './plotly/series-style.js';
export { generateDateTicks, type GenerateDateTicksOptions, type DateTicksResult, } from './plotly/date-ticks.js';
export { getColorAt, getColors, lerpColor, INFERNO, VIRIDIS, PLASMA, GRAYSCALE, BLUE_ORANGE, type ColorStop, type ColorScale, } from './plotly/colorscale.js';
export { fitTicks, hourTicks, yearTicks, hourLabel, monthTicks, xAxisFit, fitXTicks, fittedXTicks, fitValue, TICK_NUDGE, type TickOption, type FittedTicks, type FitTicksOpts, type FitTicksTrace, type FitTicksAxis, type XAxisFit, type FittedAxisTicks, } from './plotly/fit-ticks.js';
export { legendBelow, legendRows, type LegendBelowOpts, } from './plotly/legend-below.js';
export { seriesTraces, type PlotSeries, type SeriesTraces, type SeriesTracesOpts, } from './plotly/series-traces.js';
export { withMeans, type MeansFigure, type WithMeansOpts, } from './plotly/means.js';
export { usePlotAreaWidth, } from './react/usePlotAreaWidth.js';
export { useContainerWidth, } from './react/useContainerWidth.js';
export { useBreakpoints, type BreakpointConfig, type Breakpoints, } from './react/useBreakpoints.js';
export { useLegendHover, } from './react/useLegendHover.js';
export { useSoloTrace, type LegendClickEvent, } from './react/useSoloTrace.js';
export { useTraceLegend, } from './react/useTraceLegend.js';
export { usePinnedLegend, type PinnedLegendOpts, type PinnedLegendReturn, } from './react/usePinnedLegend.js';
export { useTheme, type UseThemeOptions, } from './react/useTheme.js';
export { usePlotlyHoverDismiss, } from './react/usePlotlyHoverDismiss.js';
export { useCustomHover, type HoverPoint, type HoverGroup, type CustomHoverState, type UseCustomHoverOptions, type UseCustomHoverReturn, } from './react/useCustomHover.js';
export { HoverBox, type HoverBoxProps, } from './react/HoverBox.js';
export { useHoverDock, type DockCell, type DockPoint, type DockReadout, type DockRow, type HoverDock, type HoverDockOptions, type HoverDockProps, type PointRef, type HoverPlacement, } from './react/HoverDock.js';
export { useRepelLabels, } from './react/useRepelLabels.js';
export { useLegendDragReorder, } from './react/useLegendDragReorder.js';
export { SeriesIcon, LabelIcon, type SeriesIconProps, } from './react/SeriesIcon.js';
export { PlotlyProvider, type PlotlyProviderProps, } from './react/PlotlyProvider.js';
export { Plot, type PlotProps, } from './react/Plot.js';
export { dataTableOptions, type PlotDataTableProps, type DataTableOptions, type DataTableLabels, } from './react/data-table-options.js';
export type { DataTableParts } from './react/PlotDataTable.js';
export { mobileSafeConfig, mobileSafeLayout, isTouchDevice, autoMobileLayout, autoMobileConfig, } from './mobile/touch.js';
