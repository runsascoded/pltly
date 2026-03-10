import React, { useMemo, useEffect, lazy, Suspense } from 'react'
import type { CSSProperties } from 'react'
import type { Layout, Config, PlotData } from 'plotly.js'
import { useContainerWidth } from './useContainerWidth'
import { useTheme } from './useTheme'
import { useLegendHover } from './useLegendHover'
import { useSoloTrace } from './useSoloTrace'
import { usePlotlyHoverDismiss } from './usePlotlyHoverDismiss'
import { usePlotlyBrush } from './usePlotlyBrush'
import type { UsePlotlyBrushOptions, BrushSelection } from './usePlotlyBrush'
import type { UseTraceHighlightReturn } from './useTraceHighlight'
import { themedLayout } from '../plotly/theme'
import { fadeColor } from '../plotly/fade'
import { autoMobileLayout, autoMobileConfig } from '../mobile/touch'

const PlotComponent = lazy(() => import('react-plotly.js'))

/** CSS that prevents unwanted mobile touch behaviors on the plot container */
const TOUCH_SAFE_STYLE: CSSProperties = {
  WebkitTouchCallout: 'none',
  WebkitUserSelect: 'none',
  userSelect: 'none',
  WebkitTapHighlightColor: 'transparent',
}

export interface PlotProps {
  data: Array<Partial<PlotData>>
  layout?: Partial<Layout>
  config?: Partial<Config>
  style?: CSSProperties
  /** Disable automatic mobile touch fixes (default: false) */
  disableMobileFix?: boolean
  /** Disable automatic theme detection (default: false) */
  disableTheme?: boolean
  /** Disable legend hover highlight (default: false) */
  disableLegendHover?: boolean
  /** Disable click-to-solo (default: false) */
  disableSoloTrace?: boolean
  /** Disable hover dismiss on outside click (default: false) */
  disableHoverDismiss?: boolean
  /** External trace highlight state (for custom legends). When provided, disables
      internal legend hover/solo and uses this instead. */
  highlight?: UseTraceHighlightReturn
  /** Trace names for legend interaction (auto-detected from data if omitted) */
  traceNames?: string[]
  /** Loading fallback for lazy-loaded react-plotly.js */
  fallback?: React.ReactNode
  onInitialized?: () => void
  onUpdate?: () => void
  onLegendClick?: (data: unknown) => boolean
  onLegendDoubleClick?: () => boolean
  /** Enable brush selection. Pass options object or `true` for defaults. */
  brush?: boolean | UsePlotlyBrushOptions
  /** Called when brush selection changes */
  onBrushChange?: (selection: BrushSelection | null) => void
}

/**
 * Drop-in replacement for react-plotly.js `<Plot>` that wires together:
 * - Mobile scroll fix (`dragmode: false` + `fixedrange`)
 * - Touch/selection prevention CSS
 * - Dark/light theme detection (transparent bg by default)
 * - Legend hover highlight (with `fadeColor`)
 * - Click-to-solo traces
 * - Hover dismiss on outside click
 * - Container width detection
 * - Lazy-loaded react-plotly.js (code-split)
 *
 * All features can be individually disabled.
 */
export function Plot({
  data,
  layout: userLayout,
  config: userConfig,
  style,
  disableMobileFix = false,
  disableTheme = false,
  disableLegendHover = false,
  disableSoloTrace = false,
  disableHoverDismiss = false,
  highlight,
  traceNames: userTraceNames,
  fallback,
  onInitialized: userOnInit,
  onUpdate: userOnUpdate,
  onLegendClick: userOnLegendClick,
  onLegendDoubleClick: userOnLegendDoubleClick,
  brush: brushOpt,
  onBrushChange,
}: PlotProps) {
  const { ref, width } = useContainerWidth()
  const { theme } = useTheme()
  const hoverDismiss = usePlotlyHoverDismiss(ref)
  const brushOptions = brushOpt === true ? {} : brushOpt || undefined
  const { selection: brushSelection, setup: brushSetup } = usePlotlyBrush(ref, brushOptions)

  const names = useMemo(
    () => userTraceNames ?? data.map(d => d.name).filter((n): n is string => !!n),
    [userTraceNames, data],
  )

  const { hoverTrace, handlers: legendHandlers } = useLegendHover(ref, names)
  const { activeTrace, onLegendClick, onLegendDoubleClick } = useSoloTrace(names, hoverTrace)

  const mergedLayout = useMemo<Partial<Layout>>(() => {
    const base: Partial<Layout> = {}
    if (!disableTheme) Object.assign(base, themedLayout(theme))
    if (!disableMobileFix) Object.assign(base, autoMobileLayout())
    return { ...base, ...userLayout }
  }, [disableTheme, disableMobileFix, theme, userLayout])

  const mergedConfig = useMemo<Partial<Config>>(() => {
    const base: Partial<Config> = { responsive: true, displayModeBar: false }
    if (!disableMobileFix) Object.assign(base, autoMobileConfig())
    return { ...base, ...userConfig }
  }, [disableMobileFix, userConfig])

  const styledData = useMemo(() => {
    if (highlight) return highlight.fadeTraces(data)
    if (disableLegendHover && disableSoloTrace) return data
    if (!activeTrace) return data
    return data.map(trace => {
      if (trace.name === activeTrace) return trace
      const color = typeof trace.line === 'object' && trace.line && 'color' in trace.line
        ? trace.line.color as string | undefined
        : undefined
      if (!color || !color.startsWith('#')) return { ...trace, opacity: 0.3 }
      return { ...trace, line: { ...trace.line, color: fadeColor(color) } }
    })
  }, [data, highlight, activeTrace, disableLegendHover, disableSoloTrace])

  // Forward brush selection changes to callback
  useEffect(() => {
    if (brushOpt && onBrushChange) onBrushChange(brushSelection)
  }, [brushOpt, onBrushChange, brushSelection])

  const useInternalLegend = !highlight
  const handleInit = () => {
    if (useInternalLegend && !disableLegendHover) legendHandlers.onInitialized()
    if (!disableHoverDismiss) hoverDismiss()
    if (brushOpt) brushSetup()
    userOnInit?.()
  }
  const handleUpdate = () => {
    if (useInternalLegend && !disableLegendHover) legendHandlers.onUpdate()
    if (!disableHoverDismiss) hoverDismiss()
    if (brushOpt) brushSetup()
    userOnUpdate?.()
  }
  const handleLegendClick = (event: unknown) => {
    if (useInternalLegend && !disableSoloTrace) return onLegendClick(event as Parameters<typeof onLegendClick>[0])
    return userOnLegendClick?.(event) ?? true
  }
  const handleLegendDoubleClick = () => {
    if (useInternalLegend && !disableSoloTrace) return onLegendDoubleClick()
    return userOnLegendDoubleClick?.() ?? true
  }

  const containerStyle: CSSProperties = {
    width: '100%',
    ...(disableMobileFix ? {} : TOUCH_SAFE_STYLE),
    ...style,
  }

  return (
    <div ref={ref} style={containerStyle} onContextMenu={disableMobileFix ? undefined : e => e.preventDefault()}>
      {width > 0 && (
        <Suspense fallback={fallback ?? <div style={{ width: '100%', height: '100%' }} />}>
          <PlotComponent
            data={styledData}
            layout={mergedLayout}
            config={mergedConfig}
            style={{ width: '100%', height: '100%' }}
            useResizeHandler
            onInitialized={handleInit}
            onUpdate={handleUpdate}
            onLegendClick={handleLegendClick}
            onLegendDoubleClick={handleLegendDoubleClick}
          />
        </Suspense>
      )}
    </div>
  )
}
