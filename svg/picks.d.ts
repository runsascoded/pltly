/**
 * A heatmap's picked rows and columns (pltly's; with `hovercross`, in its styles): where a press picks (a row's band of
 * the y axis's labels; a column from a panel under the heatmap, on its x axis: a line's), and how a click, a tap or a
 * drag changes the picks. `hoverCross` / `crossBands` draw them.
 */
import { type CellBox, type HoverCross, type HoverModel } from './hover.js';
/** A heatmap's picked rows and columns: indices into its z (rows: z's first index, columns: its second) */
export interface HeatmapPicks {
    trace: number;
    rows: readonly number[];
    cols: readonly number[];
}
/** One of a heatmap's rows or columns, by index (z's first index for a row, its second for a column) */
export interface HeatmapBand {
    trace: number;
    part: 'row' | 'column';
    index: number;
}
/** Where presses pick: a heatmap's (with `hovercross` showing rows) y axis's label margin, as tall as its cells; and
 *  (showing columns) each other panel on its x axis with a scatter trace (a line under it) */
export interface PickRegion {
    trace: number;
    part: 'row' | 'column';
    box: CellBox;
}
/** A figure's pick regions */
export declare function pickRegions(model: HoverModel): PickRegion[];
/** The pick region at a point (px on the figure) */
export declare const pickRegionAt: (model: HoverModel, p: {
    x: number;
    y: number;
}) => PickRegion | null;
/** The row or column a point (px on the figure) in a pick region picks: the band under it */
export declare function pickAt(model: HoverModel, p: {
    x: number;
    y: number;
}): HeatmapBand | null;
/** A heatmap's row (at `p`'s y) or column (at its x), wherever the other coordinate is; `clamp`: past its first or
 *  last band in view, that one (a drag's run, carried past the cells) */
export declare function bandAlong(model: HoverModel, trace: number, part: 'row' | 'column', p: {
    x: number;
    y: number;
}, clamp?: boolean): HeatmapBand | null;
/** How a press changes the picks:
 *  - `'click'`: a mouse's plain click: the band alone (on a picked one: without it)
 *  - `'toggle'`: a tap, or Cmd / Ctrl-click: the band added, or (picked) taken out
 *  - `'run'`: Shift-click, or a drag (from `from` to the band): those bands alone, or (`add`: Cmd / Ctrl held) added */
export type PickHow = {
    how: 'click';
} | {
    how: 'toggle';
} | {
    how: 'run';
    from: number;
    add?: boolean;
};
/** The picks after a press on `band` (`null`: none). Another heatmap's picks go */
export declare function pickWith(picks: HeatmapPicks | null | undefined, band: HeatmapBand, how: PickHow): HeatmapPicks | null;
/** Picks with their indices sorted, each once; `null` with none */
export declare function normalPicks(picks: HeatmapPicks | null | undefined): HeatmapPicks | null;
/** Whether two picks are the same (either `null`: both) */
export declare function samePicks(a: HeatmapPicks | null | undefined, b: HeatmapPicks | null | undefined): boolean;
/** Whether two bands are the same (either `null`: both) */
export declare const sameBand: (a: HeatmapBand | null | undefined, b: HeatmapBand | null | undefined) => boolean;
/** The picks' cross: their rows and columns, the rest veiled (`hovercross`'s styles); `null` with none in view */
export declare function pickCross(model: HoverModel, picks: HeatmapPicks | null | undefined): HoverCross | null;
