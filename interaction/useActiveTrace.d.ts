import { type LegendClickEvent } from '../react/useSoloTrace.js';
export interface UseActiveTraceOptions {
    /** Controlled solo/pin (see `PlotProps.soloTrace`). */
    soloTrace?: string | null;
    onSoloTraceChange?: (name: string | null) => void;
    /** Another plot's active trace; fills in when there's no local hover/pin. */
    externalActiveTrace?: string | null;
    /** Fires with the LOCAL active trace (`pinned ?? hovered`), not the external one. */
    onActiveTraceChange?: (name: string | null) => void;
    onHoverTraceChange?: (name: string | null) => void;
}
/**
 * Active-trace state shared by both backends: `active = pinned ?? hovered` (with `useSoloTrace`'s
 * un-pin hover suppression), falling back to `externalActiveTrace`; reports local changes via
 * `onActiveTraceChange` / `onHoverTraceChange`.
 */
export interface UseActiveTraceReturn {
    activeTrace: string | null;
    localActiveTrace: string | null;
    soloTrace: string | null;
    previewTrace: string | null;
    onLegendClick: (data: LegendClickEvent) => boolean;
    onLegendDoubleClick: () => boolean;
    resetSolo: () => void;
}
export declare function useActiveTrace(traceNames: string[], hoverTrace: string | null, opts: UseActiveTraceOptions): UseActiveTraceReturn;
