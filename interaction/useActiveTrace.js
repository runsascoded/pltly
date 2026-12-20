import { useEffect } from 'react';
import { useSoloTrace } from '../react/useSoloTrace.js';
/**
 * Active-trace state shared by both backends: `active = pinned ?? hovered` (with `useSoloTrace`'s
 * un-pin hover suppression), falling back to `externalActiveTrace`; reports local changes via
 * `onActiveTraceChange` / `onHoverTraceChange`.
 */
export function useActiveTrace(traceNames, hoverTrace, opts) {
    const { activeTrace: localActiveTrace, soloTrace, previewTrace, onLegendClick, onLegendDoubleClick, resetSolo } = useSoloTrace(traceNames, hoverTrace, {
        controlledSolo: opts.soloTrace,
        onControlledSoloChange: opts.onSoloTraceChange,
    });
    // soloTrace (pin) is NOT extended by the external signal — bold follows only real pins, not
    // remote hovers. Remote pins already flow through the controlled `soloTrace` prop.
    const activeTrace = localActiveTrace ?? opts.externalActiveTrace ?? null;
    const { onActiveTraceChange, onHoverTraceChange } = opts;
    useEffect(() => { onActiveTraceChange?.(localActiveTrace); }, [localActiveTrace, onActiveTraceChange]);
    useEffect(() => { onHoverTraceChange?.(hoverTrace); }, [hoverTrace, onHoverTraceChange]);
    return { activeTrace, localActiveTrace, soloTrace, previewTrace, onLegendClick, onLegendDoubleClick, resetSolo };
}
