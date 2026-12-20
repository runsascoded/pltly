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
export { aggregate, } from './core/aggregate';
export { rolling, rollingRaw, } from './core/rolling';
export { TIME_WINDOWS, generateStepWindows, findOptimalWindow, getValidWindows, } from './core/windows';
export { detectGaps, splitAtGaps, } from './core/gaps';
export { flattenPoint, flattenAll, flattenDatePoint, flattenDateAll, unflattenPoint, unflattenAll, } from './core/flatten';
export { aggregateDate, aggregateLinear, rollingDate, rollingLinear, getDefaultWindows, } from './core/modes';
export { modeParam, resolveMode, valueParam, labelParam, labelModes, resolveLabels, legendModeParam, FADE_OPACITY, } from './core/plot-modes';
export { iconShapes, iconSvg, } from './core/series-icons';
export { fmtNum, fmtPct, } from './core/fmt';
// React hooks and components
export { useAggregation, useDateAggregation, useLinearAggregation, } from './react/useAggregation';
export { useMultiSeriesAggregation, } from './react/useMultiSeriesAggregation';
export { AggregationControl, } from './react/AggregationControl';
// Plotly utilities
export { buildTraces, } from './plotly/traces';
export { getResponsiveTicks, createLayout, } from './plotly/layout';
export { lerp, narrowYearTicks, responsiveMargins, } from './plotly/responsive';
export { fadeColor, lightenColor, } from './plotly/fade';
export { themedLayout, DARK_THEME, LIGHT_THEME, } from './plotly/theme';
export { repelLabels, repelToAnnotations, } from './plotly/repel';
export { getSeriesLineProps, } from './plotly/series-style';
export { generateDateTicks, } from './plotly/date-ticks';
export { getColorAt, getColors, lerpColor, INFERNO, VIRIDIS, PLASMA, GRAYSCALE, BLUE_ORANGE, } from './plotly/colorscale';
export { fitTicks, hourTicks, yearTicks, hourLabel, } from './plotly/fit-ticks';
export { legendBelow, legendRows, } from './plotly/legend-below';
export { seriesTraces, } from './plotly/series-traces';
// React: container/breakpoint hooks
export { usePlotAreaWidth, } from './react/usePlotAreaWidth';
export { useContainerWidth, } from './react/useContainerWidth';
export { useBreakpoints, } from './react/useBreakpoints';
// React: interaction hooks
export { useLegendHover, } from './react/useLegendHover';
export { useSoloTrace, } from './react/useSoloTrace';
export { useTraceLegend, } from './react/useTraceLegend';
export { usePinnedLegend, } from './react/usePinnedLegend';
export { useTheme, } from './react/useTheme';
export { usePlotlyHoverDismiss, } from './react/usePlotlyHoverDismiss';
export { useCustomHover, } from './react/useCustomHover';
export { HoverBox, } from './react/HoverBox';
export { useRepelLabels, } from './react/useRepelLabels';
export { useLegendDragReorder, } from './react/useLegendDragReorder';
export { SeriesIcon, LabelIcon, } from './react/SeriesIcon';
export { PlotlyProvider, } from './react/PlotlyProvider';
export { Plot, } from './react/Plot';
// Mobile utilities
export { mobileSafeConfig, mobileSafeLayout, isTouchDevice, autoMobileLayout, autoMobileConfig, } from './mobile/touch';
