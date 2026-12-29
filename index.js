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
// Core algorithms
export { aggregate, } from './core/aggregate.js';
export { rolling, rollingRaw, } from './core/rolling.js';
export { TIME_WINDOWS, generateStepWindows, findOptimalWindow, getValidWindows, } from './core/windows.js';
export { detectGaps, splitAtGaps, } from './core/gaps.js';
export { flattenPoint, flattenAll, flattenDatePoint, flattenDateAll, unflattenPoint, unflattenAll, } from './core/flatten.js';
export { aggregateDate, aggregateLinear, rollingDate, rollingLinear, getDefaultWindows, } from './core/modes.js';
export { modeParam, resolveMode, valueParam, labelParam, labelModes, labelOptions, LABEL_MODES, resolveLabels, legendModeParam, FADE_OPACITY, } from './core/plot-modes.js';
export { iconShapes, iconSvg, } from './core/series-icons.js';
export { fmtNum, fmtPct, } from './core/fmt.js';
export { figureTable, formatCell, roundCell, toCsv, csvFileName, } from './core/table.js';
export { MEAN_MODES, meanParam, resolveMeanMode, meanLabel, meanWindow, seriesMeans, meanLine, } from './core/means.js';
// React hooks and components
export { useAggregation, useDateAggregation, useLinearAggregation, } from './react/useAggregation.js';
export { useMultiSeriesAggregation, } from './react/useMultiSeriesAggregation.js';
export { AggregationControl, } from './react/AggregationControl.js';
// Plotly utilities
export { buildTraces, } from './plotly/traces.js';
export { getResponsiveTicks, createLayout, } from './plotly/layout.js';
export { lerp, narrowYearTicks, responsiveMargins, } from './plotly/responsive.js';
export { fadeColor, lightenColor, } from './plotly/fade.js';
export { themedLayout, themedHoverLabel, DARK_THEME, LIGHT_THEME, } from './plotly/theme.js';
export { defaultHovermode, traceColors, withHoverColors, withHoverLabelDefaults, TRACE_BGCOLOR, } from './plotly/hover-defaults.js';
export { stackTraceorder, withStackTraceorder, } from './plotly/stack-order.js';
export { repelLabels, repelToAnnotations, } from './plotly/repel.js';
export { getSeriesLineProps, } from './plotly/series-style.js';
export { generateDateTicks, } from './plotly/date-ticks.js';
export { getColorAt, getColors, lerpColor, INFERNO, VIRIDIS, PLASMA, GRAYSCALE, BLUE_ORANGE, } from './plotly/colorscale.js';
export { fitTicks, hourTicks, yearTicks, hourLabel, monthTicks, xAxisFit, fitXTicks, fittedXTicks, fitValue, TICK_NUDGE, } from './plotly/fit-ticks.js';
export { legendBelow, legendRows, } from './plotly/legend-below.js';
export { seriesTraces, } from './plotly/series-traces.js';
export { withMeans, } from './plotly/means.js';
// React: container/breakpoint hooks
export { usePlotAreaWidth, } from './react/usePlotAreaWidth.js';
export { useContainerWidth, } from './react/useContainerWidth.js';
export { useBreakpoints, } from './react/useBreakpoints.js';
// React: interaction hooks
export { useLegendHover, } from './react/useLegendHover.js';
export { useSoloTrace, } from './react/useSoloTrace.js';
export { useTraceLegend, } from './react/useTraceLegend.js';
export { usePinnedLegend, } from './react/usePinnedLegend.js';
export { useTheme, } from './react/useTheme.js';
export { usePlotlyHoverDismiss, } from './react/usePlotlyHoverDismiss.js';
export { useCustomHover, } from './react/useCustomHover.js';
export { HoverBox, } from './react/HoverBox.js';
export { useHoverDock, } from './react/HoverDock.js';
export { useRepelLabels, } from './react/useRepelLabels.js';
export { useLegendDragReorder, } from './react/useLegendDragReorder.js';
export { SeriesIcon, LabelIcon, } from './react/SeriesIcon.js';
export { PlotlyProvider, } from './react/PlotlyProvider.js';
export { Plot, } from './react/Plot.js';
export { PlotDataTable, useDataTable, } from './react/PlotDataTable.js';
// Mobile utilities
export { mobileSafeConfig, mobileSafeLayout, isTouchDevice, autoMobileLayout, autoMobileConfig, } from './mobile/touch.js';
