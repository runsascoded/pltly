/**
 * A heatmap cell, as both backends' hover events name it: its trace (`curveNumber`) and `[row, column]` in its `z`
 * (`pointNumber`). The SVG backend's cell pin (`<SvgPlot pinnedCell>`) and the hover dock's cells are these.
 */
export interface CellRef {
    trace: number;
    cell: readonly [number, number];
}
export declare const sameCell: (a: CellRef | null | undefined, b: CellRef | null | undefined) => boolean;
/** The same `CellsShown`: each the same cell, or both none */
export declare const sameCells: (a: CellsShown, b: CellsShown) => boolean;
/** A point of a trace, as hover events name it (`curveNumber`, `pointNumber`): the hover dock's points, in a figure with a
 *  heatmap, and their marks (`<SvgPlot pinnedPoints>`) */
/** The heatmap cells a chart shows: the hovered one (a mouse's, the keyboard's, a scrub's; not a tap's) and the pinned
 *  one (`onCellsChange`) */
export interface CellsShown {
    hovered: CellRef | null;
    pinned: CellRef | null;
}
export interface PointRef {
    trace: number;
    index: number;
}
export declare const samePoints: (a: readonly PointRef[] | null | undefined, b: readonly PointRef[] | null | undefined) => boolean;
/** A hover event's points that aren't heatmap cells, in its order */
export declare function eventPoints(event: {
    points?: readonly {
        curveNumber?: number;
        pointNumber?: unknown;
    }[];
}): PointRef[];
/** A hover event's first heatmap cell (a point whose `pointNumber` is `[row, column]`) */
export declare function eventCell(event: {
    points?: readonly {
        curveNumber?: number;
        pointNumber?: unknown;
    }[];
}): CellRef | null;
