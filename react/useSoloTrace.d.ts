export interface LegendClickEvent {
    data: {
        name: string;
    }[];
    curveNumber: number;
}
/**
 * Click to solo a trace (hide all others), double-click to reset.
 * Integrates with `useLegendHover` — `activeTrace = hoverTrace ?? soloTrace`.
 */
export declare function useSoloTrace(traceNames: string[], hoverTrace?: string | null): {
    soloTrace: string | null;
    activeTrace: string | null;
    onLegendClick: (data: LegendClickEvent) => boolean;
    onLegendDoubleClick: () => boolean;
};
//# sourceMappingURL=useSoloTrace.d.ts.map