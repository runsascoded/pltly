import React from 'react';
import type { Data } from 'plotly.js';
export interface TraceHighlightHandlers {
    onPointerEnter: (e: React.PointerEvent) => void;
    onPointerLeave: (e: React.PointerEvent) => void;
    onClick: () => void;
}
export interface UseTraceHighlightReturn {
    /** Currently highlighted trace (pin > hover > solo) */
    activeTrace: string | null;
    /** Currently soloed trace (null = all visible) */
    soloTrace: string | null;
    /** Call on legend item mouseenter / touchstart */
    setHoverTrace: (name: string | null) => void;
    /** Call on legend item click/tap to toggle solo */
    toggleSolo: (name: string) => void;
    /** Reset solo state */
    resetSolo: () => void;
    /** Apply fade to non-active traces. Pass your Plotly `data` array, get back styled copy. */
    fadeTraces: (data: Data[]) => Data[];
    /** Currently pinned trace (null = no pin) */
    pinnedTrace: string | null;
    /** Whether any trace is pinned */
    isPinned: boolean;
    /** Toggle pin on a trace. Click pinned → unpin. Click other → switch pin. */
    togglePin: (name: string) => void;
    /** Clear pin (for "click empty space to unpin") */
    clearPin: () => void;
    /** Touch-aware event handlers for a custom legend item.
     *  Desktop: hover sets highlight, click pins. Touch: click pins/unpins directly. */
    handlers: (label: string) => TraceHighlightHandlers;
}
/**
 * Decoupled trace highlight/solo hook. Owns the state machine + fading logic,
 * with imperative setters the app calls from its own legend UI.
 *
 * For apps using Plotly's built-in legend, use `<Plot>` directly (which wires
 * `useLegendHover` + `useSoloTrace` internally). This hook is for custom legends.
 */
export interface UseTraceHighlightOptions {
    /** Debounce delay (ms) for mouseout (null → clear). Default: 0 (immediate).
     *  Useful for custom legends with gaps between items (e.g. y-aligned logos). */
    debounceMs?: number;
}
export declare function useTraceHighlight(traceNames: string[], opts?: UseTraceHighlightOptions): UseTraceHighlightReturn;
//# sourceMappingURL=useTraceHighlight.d.ts.map