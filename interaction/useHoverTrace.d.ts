/** Mouseout → "no hover" delay (one frame), so moving between adjacent legend items doesn't flash
 *  "no hover": the next item's mouseover cancels it. */
export declare const HOVER_OUT_DEBOUNCE_MS = 16;
/**
 * Transient legend-hover state, renderer-agnostic: `over(name)` on an item's mouseover, `out()` on
 * its mouseout (debounced by `HOVER_OUT_DEBOUNCE_MS`). Names not in `traceNames` are ignored, and a
 * hovered name that disappears from `traceNames` is cleared.
 */
export declare function useHoverTrace(traceNames: string[]): {
    hoverTrace: string | null;
    over: (name: string) => void;
    out: () => void;
};
