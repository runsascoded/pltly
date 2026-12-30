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
export {
  aggregate,
  type AggregateOptions,
  type AggregatedPoint,
  type MetricStats,
} from './core/aggregate'

export {
  rolling,
  rollingRaw,
  type RollingOptions,
  type RollingRawOptions,
  type SmoothedPoint,
  type SmoothedMetric,
} from './core/rolling'

export {
  TIME_WINDOWS,
  generateStepWindows,
  findOptimalWindow,
  getValidWindows,
  type WindowConfig,
} from './core/windows'

export {
  detectGaps,
  splitAtGaps,
} from './core/gaps'

export {
  flattenPoint,
  flattenAll,
  flattenDatePoint,
  flattenDateAll,
  unflattenPoint,
  unflattenAll,
  type FlatAggregatedPoint,
  type FlatDateAggregatedPoint,
} from './core/flatten'

export {
  aggregateDate,
  aggregateLinear,
  rollingDate,
  rollingLinear,
  getDefaultWindows,
  type XAxisMode,
  type DateAggregateOptions,
  type DateAggregatedPoint,
  type DateRollingOptions,
  type DateSmoothedPoint,
  type LinearAggregateOptions,
  type LinearAggregatedPoint,
  type LinearRollingOptions,
  type LinearSmoothedPoint,
} from './core/modes'

export {
  modeParam,
  resolveMode,
  valueParam,
  labelParam,
  labelModes,
  labelOptions,
  LABEL_MODES,
  resolveLabels,
  legendModeParam,
  FADE_OPACITY,
  type PlotMode,
  type ValueMode,
  type PctOf,
  type LabelMode,
  type LabelOff,
  type LabelOption,
  type LegendMode,
  type UrlCodec,
} from './core/plot-modes'

export {
  iconShapes,
  iconSvg,
  type IconColors,
  type IconShow,
} from './core/series-icons'

export {
  fmtNum,
  fmtPct,
} from './core/fmt'

// (`figureTable`, `toCsv`, …: `pltly/core/table`; `<PlotDataTable>`, `useDataTable`: `pltly/react/datatable`.
// Charts load them only when they show a table or a hover dock.)
export type {
  TableCell,
  TableTrace,
  TableLayout,
} from './core/table-row'

export type {
  CsvOpts,
  DataTable,
  FigureTableOpts,
} from './core/table'

export {
  MEAN_MODES,
  meanParam,
  resolveMeanMode,
  meanLabel,
  meanWindow,
  seriesMeans,
  meanLine,
  type MeanMode,
  type SeriesValues,
} from './core/means'

// React hooks and components
export {
  useAggregation,
  useDateAggregation,
  useLinearAggregation,
  type UseAggregationOptions,
  type UseAggregationResult,
  type UseDateAggregationOptions,
  type UseDateAggregationResult,
  type UseLinearAggregationOptions,
  type UseLinearAggregationResult,
  type DateAggregatedPoint as ReactDateAggregatedPoint,
  type DateSmoothedPoint as ReactDateSmoothedPoint,
} from './react/useAggregation'

export {
  useMultiSeriesAggregation,
  type SeriesData,
  type UseMultiSeriesAggregationOptions,
  type SeriesAggregatedData,
  type UseMultiSeriesAggregationResult,
} from './react/useMultiSeriesAggregation'

export {
  AggregationControl,
  type AggregationControlProps,
} from './react/AggregationControl'

// Plotly utilities
export {
  buildTraces,
  type TraceConfig,
  type BuildTracesOptions,
  type PlotlyTrace,
} from './plotly/traces'

export {
  getResponsiveTicks,
  createLayout,
  type ResponsiveTicksOptions,
  type CreateLayoutOptions,
} from './plotly/layout'

export {
  lerp,
  narrowYearTicks,
  responsiveMargins,
} from './plotly/responsive'

export {
  fadeColor,
  lightenColor,
  type FadeOptions,
} from './plotly/fade'

export {
  themedLayout,
  themedHoverLabel,
  DARK_THEME,
  LIGHT_THEME,
  type PlotTheme,
} from './plotly/theme'

export {
  defaultHovermode,
  traceColors,
  withHoverColors,
  withHoverLabelDefaults,
  TRACE_BGCOLOR,
  type DefaultHovermode,
} from './plotly/hover-defaults'

export {
  stackTraceorder,
  withStackTraceorder,
  type StackOrderTrace,
  type StackOrderLayout,
} from './plotly/stack-order'

export {
  repelLabels,
  repelToAnnotations,
} from './plotly/repel'

export {
  type RepelPoint,
  type RepelObstacle,
  type RepelOptions,
  type RepelOffset,
  type RepelPlacement,
  type RepelLayout,
} from './plotly/repel-types'

export {
  getSeriesLineProps,
  type SeriesStrategy,
  type HslConfig,
  type SeriesStyleConfig,
  type LineProps,
} from './plotly/series-style'

export {
  generateDateTicks,
  type GenerateDateTicksOptions,
  type DateTicksResult,
} from './plotly/date-ticks'

export {
  getColorAt,
  getColors,
  lerpColor,
  INFERNO,
  VIRIDIS,
  PLASMA,
  GRAYSCALE,
  BLUE_ORANGE,
  type ColorStop,
  type ColorScale,
} from './plotly/colorscale'

export {
  fitTicks,
  hourTicks,
  yearTicks,
  hourLabel,
  monthTicks,
  xAxisFit,
  fitXTicks,
  fittedXTicks,
  fitValue,
  TICK_NUDGE,
  type TickOption,
  type FittedTicks,
  type FitTicksOpts,
  type FitTicksTrace,
  type FitTicksAxis,
  type XAxisFit,
  type FittedAxisTicks,
} from './plotly/fit-ticks'

export {
  legendBelow,
  legendRows,
  type LegendBelowOpts,
} from './plotly/legend-below'

export {
  seriesTraces,
  type PlotSeries,
  type SeriesTraces,
  type SeriesTracesOpts,
} from './plotly/series-traces'

export {
  withMeans,
  type MeansFigure,
  type WithMeansOpts,
} from './plotly/means'

// React: container/breakpoint hooks
export {
  usePlotAreaWidth,
} from './react/usePlotAreaWidth'

export {
  useContainerWidth,
} from './react/useContainerWidth'

export {
  useBreakpoints,
  type BreakpointConfig,
  type Breakpoints,
} from './react/useBreakpoints'

// React: interaction hooks
export {
  useLegendHover,
} from './react/useLegendHover'

export {
  useSoloTrace,
  type LegendClickEvent,
} from './react/useSoloTrace'

export {
  useTraceLegend,
} from './react/useTraceLegend'

export {
  usePinnedLegend,
  type PinnedLegendOpts,
  type PinnedLegendReturn,
} from './react/usePinnedLegend'

export {
  useTheme,
  type UseThemeOptions,
} from './react/useTheme'

export {
  usePlotlyHoverDismiss,
} from './react/usePlotlyHoverDismiss'

export {
  useCustomHover,
  type HoverPoint,
  type HoverGroup,
  type CustomHoverState,
  type UseCustomHoverOptions,
  type UseCustomHoverReturn,
} from './react/useCustomHover'

export {
  HoverBox,
  type HoverBoxProps,
} from './react/HoverBox'

export {
  useHoverDock,
  type DockCell,
  type DockPoint,
  type DockReadout,
  type DockRow,
  type HoverDock,
  type HoverDockOptions,
  type HoverDockProps,
  type PointRef,
  type HoverPlacement,
} from './react/HoverDock'

export {
  useRepelLabels,
} from './react/useRepelLabels'

export {
  useLegendDragReorder,
} from './react/useLegendDragReorder'

export {
  SeriesIcon,
  LabelIcon,
  type SeriesIconProps,
} from './react/SeriesIcon'

export {
  PlotlyProvider,
  type PlotlyProviderProps,
} from './react/PlotlyProvider'

export {
  Plot,
  type PlotProps,
} from './react/Plot'

export {
  dataTableOptions,
  type PlotDataTableProps,
  type DataTableOptions,
  type DataTableLabels,
} from './react/data-table-options'

export type { DataTableParts } from './react/PlotDataTable'

// Mobile utilities
export {
  mobileSafeConfig,
  mobileSafeLayout,
  isTouchDevice,
  autoMobileLayout,
  autoMobileConfig,
} from './mobile/touch'
