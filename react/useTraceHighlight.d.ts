import type { PlotData } from 'plotly.js';
export interface UseTraceHighlightReturn {
    /** Currently highlighted trace (hover takes priority over solo) */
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
    fadeTraces: (data: Array<Partial<PlotData>>) => Array<Partial<PlotData>>;
}
/**
 * Decoupled trace highlight/solo hook. Owns the state machine + fading logic,
 * with imperative setters the app calls from its own legend UI.
 *
 * For apps using Plotly's built-in legend, use `<Plot>` directly (which wires
 * `useLegendHover` + `useSoloTrace` internally). This hook is for custom legends.
 */
export declare function useTraceHighlight(traceNames: string[]): UseTraceHighlightReturn;
//# sourceMappingURL=useTraceHighlight.d.ts.map