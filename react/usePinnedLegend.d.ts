export type PinnedLegendOpts = {
    /** All possible legend items (data keys, not display names).
     *  IMPORTANT: Must be a stable reference (not a new array each render). */
    allItems: readonly string[];
    /** Currently selected items */
    selectedItems: string[];
    /** Setter for selected items (hook calls this on hover/pin/unpin) */
    setSelectedItems: (items: string[]) => void;
    /** Map from item keys to display names (trace names in Plotly legend) */
    nameMap?: Record<string, string>;
    /** Whether this legend dimension is currently active.
     *  For multi-group cases (e.g. station vs dayType toggle), set false
     *  for the inactive group. Default: true */
    active?: boolean;
    /** Optional shared containerRef (when multiple hook instances share one plot) */
    containerRef?: React.RefObject<HTMLDivElement>;
    /** CSS selectors for elements that should NOT trigger "click to unpin".
     *  Merged with defaults (.legend .traces, etc.) */
    unpinExcludeSelectors?: string[];
    /** How to handle non-active traces on hover/pin: 'fade' dims to fadeOpacity,
     *  'hide' sets opacity to 0. Can be changed dynamically (e.g. via a toggle).
     *  Default: 'fade' */
    soloMode?: 'fade' | 'hide';
    /** Opacity for faded (non-active) traces. Default: 0.4 */
    fadeOpacity?: number;
};
export type PinnedLegendReturn = {
    /** Ref to attach to the plot container div */
    containerRef: React.RefObject<HTMLDivElement>;
    /** Trace names (display names, for Plotly) */
    traceNames: string[];
    /** Raw hover state (trace display name) */
    hoverTrace: string | null;
    /** Raw hover state (item key) */
    hoveredItem: string | null;
    /** Pin-aware active item (display name, null when all visible) */
    activeItem: string | null;
    /** Whether all items are selected (no filtering active) */
    isAllSelected: boolean;
    /** Returns true if the given trace name should be visually faded */
    isFaded: (traceName: string) => boolean;
    /** Hover-inclusive effective selection (for downstream filtering) */
    effectiveItems: string[];
    /** Legend click handler — pass to `<Plot onLegendClick>` */
    onLegendClick: (event: unknown) => boolean;
    /** Legend double-click handler — pass to `<Plot onLegendDoubleClick>` */
    onLegendDoubleClick: () => boolean;
    /** Call from `<Plot onAfterPlot>` to reattach handlers and apply styling */
    onAfterPlot: () => void;
    /** Container click handler — attach to plot wrapper div to unpin on empty-space click */
    onContainerClick: (e: React.MouseEvent) => void;
    /** Picker integration: resets pin, updates restore-snapshot */
    onPickerChange: (items: string[]) => void;
    /** Programmatic unpin */
    clearPin: () => void;
    /** Whether a trace is currently pinned */
    isPinned: boolean;
};
/**
 * High-level legend interaction hook with pin-to-select behavior.
 *
 * - **Hover** a legend item to transiently highlight its trace
 * - **Click** to "pin" (persistent selection that survives hover-out)
 * - **Click again** to unpin, **click different item** to switch pin
 * - **Click empty space** to unpin
 * - Pinned item is **bold**, others faded but hoverable (0.7 opacity cue)
 *
 * Wraps `useTraceLegend` which wraps `useLegendHover`.
 */
export declare function usePinnedLegend({ allItems, selectedItems, setSelectedItems, nameMap, active, containerRef: externalContainerRef, unpinExcludeSelectors, soloMode, fadeOpacity, }: PinnedLegendOpts): PinnedLegendReturn;
