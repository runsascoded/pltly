export interface LegendClickEvent {
    data: {
        name: string;
    }[];
    curveNumber: number;
}
/**
 * Click to pin a trace (solo it), click again or double-click to unpin.
 *
 * Pin takes priority over hover for plot rendering:
 * - `activeTrace = soloTrace ?? hoverTrace` (pin wins)
 * - When pinned, hovering other LIs shows a bold preview (click-to-switch signal)
 *   but does NOT change the plot.
 *
 * When un-pinning (clicking the active solo trace), hover is temporarily suppressed
 * so the visual change is immediate even though the cursor is still on the legend item.
 */
export declare function useSoloTrace(traceNames: string[], hoverTrace?: string | null, options?: {
    /** Controlled solo value. When provided (even as `null`), internal solo
     *  state is ignored and all reads flow through this prop. Pass `undefined`
     *  for uncontrolled. */
    controlledSolo?: string | null;
    /** Fires when a user interaction would change the solo value. Required with
     *  controlled `controlledSolo` — the consumer must update their state from
     *  this callback and pass the new value back via `controlledSolo`. */
    onControlledSoloChange?: (next: string | null) => void;
}): {
    soloTrace: string | null;
    activeTrace: string | null;
    /** When pinned, the hovered (non-pinned) trace for bold-preview styling. null otherwise. */
    previewTrace: string | null;
    onLegendClick: (data: LegendClickEvent) => boolean;
    onLegendDoubleClick: () => boolean;
    resetSolo: () => void;
};
