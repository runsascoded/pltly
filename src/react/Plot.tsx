import React, { useMemo } from 'react'
import type { CSSProperties } from 'react'
import type { Layout, Config, PlotData } from 'plotly.js'
import { useContainerWidth } from './useContainerWidth'
import { useTheme } from './useTheme'
import { useLegendHover } from './useLegendHover'
import { useSoloTrace } from './useSoloTrace'
import { themedLayout } from '../plotly/theme'
import { fadeColor } from '../plotly/fade'
import { autoMobileLayout, autoMobileConfig } from '../mobile/touch'

/**
 * Lazy-load react-plotly.js so pltly doesn't bundle it.
 * Consumers must have `react-plotly.js` installed.
 */
let PlotComponent: React.ComponentType<{
  data: Array<Partial<PlotData>>
  layout?: Partial<Layout>
  config?: Partial<Config>
  style?: CSSProperties
  useResizeHandler?: boolean
  onInitialized?: () => void
  onUpdate?: () => void
  onLegendClick?: (data: unknown) => boolean
  onLegendDoubleClick?: () => boolean
}> | null = null

function getPlotComponent() {
  if (!PlotComponent) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      PlotComponent = require('react-plotly.js').default
    } catch {
      throw new Error('pltly: react-plotly.js is required as a peer dependency')
    }
  }
  return PlotComponent!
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
  /** Trace names for legend interaction (auto-detected from data if omitted) */
  traceNames?: string[]
  onInitialized?: () => void
  onUpdate?: () => void
  onLegendClick?: (data: unknown) => boolean
  onLegendDoubleClick?: () => boolean
}

/**
 * Drop-in replacement for react-plotly.js `<Plot>` that wires together:
 * - Mobile scroll fix (`dragmode: false` + `fixedrange`)
 * - Dark/light theme detection
 * - Legend hover highlight (with `fadeColor`)
 * - Click-to-solo traces
 * - Container width detection
 *
 * All features can be individually disabled. All react-plotly.js props pass through.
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
  traceNames: userTraceNames,
  onInitialized: userOnInit,
  onUpdate: userOnUpdate,
  onLegendClick: userOnLegendClick,
  onLegendDoubleClick: userOnLegendDoubleClick,
}: PlotProps) {
  const ReactPlot = getPlotComponent()
  const { ref, width } = useContainerWidth()
  const { theme } = useTheme()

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
    const base: Partial<Config> = { responsive: true }
    if (!disableMobileFix) Object.assign(base, autoMobileConfig())
    return { ...base, ...userConfig }
  }, [disableMobileFix, userConfig])

  const styledData = useMemo(() => {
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
  }, [data, activeTrace, disableLegendHover, disableSoloTrace])

  const handleInit = () => {
    if (!disableLegendHover) legendHandlers.onInitialized()
    userOnInit?.()
  }
  const handleUpdate = () => {
    if (!disableLegendHover) legendHandlers.onUpdate()
    userOnUpdate?.()
  }
  const handleLegendClick = (event: unknown) => {
    if (!disableSoloTrace) return onLegendClick(event as Parameters<typeof onLegendClick>[0])
    return userOnLegendClick?.(event) ?? true
  }
  const handleLegendDoubleClick = () => {
    if (!disableSoloTrace) return onLegendDoubleClick()
    return userOnLegendDoubleClick?.() ?? true
  }

  return (
    <div ref={ref} style={{ width: '100%', ...style }}>
      {width > 0 && (
        <ReactPlot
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
      )}
    </div>
  )
}
