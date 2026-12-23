import { useEffect } from 'react'
import { useSoloTrace, type LegendClickEvent } from '../react/useSoloTrace'

export interface UseActiveTraceOptions {
  /** Controlled solo/pin (see `PlotProps.soloTrace`). */
  soloTrace?: string | null
  onSoloTraceChange?: (name: string | null) => void
  /** Another plot's active trace; fills in when there's no local hover/pin. */
  externalActiveTrace?: string | null
  /** Fires with the LOCAL active trace (`pinned ?? hovered`), not the external one. */
  onActiveTraceChange?: (name: string | null) => void
  onHoverTraceChange?: (name: string | null) => void
}

/**
 * Active-trace state shared by both backends: `active = pinned ?? hovered` (with `useSoloTrace`'s
 * un-pin hover suppression), falling back to `externalActiveTrace`; reports local changes via
 * `onActiveTraceChange` / `onHoverTraceChange`.
 */
export interface UseActiveTraceReturn {
  activeTrace: string | null
  localActiveTrace: string | null
  soloTrace: string | null
  previewTrace: string | null
  onLegendClick: (data: LegendClickEvent) => boolean
  onLegendDoubleClick: () => boolean
  resetSolo: () => void
}

export function useActiveTrace(traceNames: string[], hoverTrace: string | null, opts: UseActiveTraceOptions): UseActiveTraceReturn {
  const { activeTrace: localActiveTrace, soloTrace, previewTrace, onLegendClick, onLegendDoubleClick, resetSolo } = useSoloTrace(traceNames, hoverTrace, {
    controlledSolo: opts.soloTrace,
    onControlledSoloChange: opts.onSoloTraceChange,
  })
  // soloTrace (pin) is NOT extended by the external signal — bold follows only real pins, not
  // remote hovers. Remote pins already flow through the controlled `soloTrace` prop.
  const activeTrace = localActiveTrace ?? opts.externalActiveTrace ?? null
  const { onActiveTraceChange, onHoverTraceChange } = opts
  useEffect(() => { onActiveTraceChange?.(localActiveTrace) }, [localActiveTrace, onActiveTraceChange])
  useEffect(() => { onHoverTraceChange?.(hoverTrace) }, [hoverTrace, onHoverTraceChange])
  return { activeTrace, localActiveTrace, soloTrace, previewTrace, onLegendClick, onLegendDoubleClick, resetSolo }
}
