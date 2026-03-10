import React from 'react';
/** 1D range selection (x-only or y-only, depending on `axis` option) */
export interface BrushSelection1D {
    /** Range start (lower bound) */
    r0: number;
    /** Range end (upper bound) */
    r1: number;
}
/** 2D box selection */
export interface BrushSelection2D {
    x0: number;
    x1: number;
    y0: number;
    y1: number;
}
export type BrushSelection = BrushSelection1D | BrushSelection2D;
export interface UsePlotlyBrushOptions {
    /** Which axis/axes to capture selection on. Default: 'x' */
    axis?: 'x' | 'y' | 'xy';
    /** Whether to auto-set Plotly's dragmode to 'select'. Default: true */
    setDragmode?: boolean;
}
export interface UsePlotlyBrushReturn {
    /** Current brush selection, or null if nothing selected */
    selection: BrushSelection | null;
    /** Clear the current selection */
    clearSelection: () => void;
    /** Call from onInitialized / onUpdate to attach event listeners */
    setup: () => void;
}
/**
 * Captures Plotly's native `plotly_selected` and `plotly_deselect` events,
 * normalizing the selection into a typed range.
 *
 * Works with any Plotly div ref — use standalone, or wire through `<Plot>`.
 */
export declare function usePlotlyBrush(containerRef: React.RefObject<HTMLDivElement>, options?: UsePlotlyBrushOptions): UsePlotlyBrushReturn;
//# sourceMappingURL=usePlotlyBrush.d.ts.map