export interface LegendClickEvent {
    data: {
        name: string;
    }[];
    curveNumber: number;
}
/**
 * Click to solo a trace (hide all others), click again or double-click to reset.
 * Integrates with `useLegendHover` — `activeTrace = hoverTrace ?? soloTrace`.
 *
 * When un-soloing (clicking the active solo trace), hover is temporarily suppressed
 * so the visual change is immediate even though the cursor is still on the legend item.
 */
export declare function useSoloTrace(traceNames: string[], hoverTrace?: string | null): {
    soloTrace: string | null;
    activeTrace: string | null;
    onLegendClick: (data: LegendClickEvent) => boolean;
    onLegendDoubleClick: () => boolean;
    resetSolo: () => void;
};
//# sourceMappingURL=useSoloTrace.d.ts.map