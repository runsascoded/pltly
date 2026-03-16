/**
 * Legend interaction hook for selection-based plots (stacked bars, multi-series).
 *
 * Wraps `useLegendHover` with:
 * - `nameMap` (item key → display name) for indirect trace naming
 * - `isFaded(traceName)` based on selection state + hover
 * - Legend DOM opacity styling via `attachLegend()`
 * - Solo/restore click behavior
 *
 * For pin-to-select behavior, wrap with `usePinnedLegend`.
 */
export declare function useTraceLegend(allItems: readonly string[], selectedItems: string[], setSelectedItems: (items: string[]) => void, nameMap?: Record<string, string>, 
/** Items to restore when un-soloing via LI click (defaults to allItems). */
restoreItems?: readonly string[], 
/** Optional external containerRef (for shared-ref cases). */
externalContainerRef?: React.RefObject<HTMLDivElement>): {
    containerRef: import("react").RefObject<HTMLDivElement>;
    traceNames: string[];
    hoverTrace: string | null;
    hoveredItem: string | null;
    activeItem: string | null;
    effectiveItems: string[];
    isAllSelected: boolean;
    isFaded: (name: string) => boolean;
    onLegendClick: (event: unknown) => boolean;
    onLegendDoubleClick: () => boolean;
    attachLegend: () => void;
};
//# sourceMappingURL=useTraceLegend.d.ts.map