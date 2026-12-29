/**
 * A heatmap cell, as both backends' hover events name it: its trace (`curveNumber`) and `[row, column]` in its `z`
 * (`pointNumber`). The SVG backend's cell pin (`<SvgPlot pinnedCell>`) and the hover dock's cells are these.
 */
export interface CellRef {
    trace: number;
    cell: readonly [number, number];
}
export declare const sameCell: (a: CellRef | null | undefined, b: CellRef | null | undefined) => boolean;
/** A hover event's first heatmap cell (a point whose `pointNumber` is `[row, column]`) */
export declare function eventCell(event: {
    points?: readonly {
        curveNumber?: number;
        pointNumber?: unknown;
    }[];
}): CellRef | null;
