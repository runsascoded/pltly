import { type Scene } from './scene.js';
import type { MeasureText } from './legend.js';
import type { Trace } from './schema.js';
import { type PlacedEventPoint } from './hover.js';
import { type HeatmapBand, type HeatmapPicks } from './picks.js';
import type { ScrubDirection, TouchClaim } from './pan.js';
import { type CellRef, type CellsShown, type PointRef } from '../interaction/cells.js';
/** plotly `plotly_hover` / `plotly_unhover` event data (the fields consumers read). */
export interface HoverEvent {
    points: PlacedEventPoint[];
    event?: Event;
    /** Pointer position in data space (ms on date axes, the data on log axes), plotly `xvals` / `yvals`. */
    xvals?: number[];
    yvals?: number[];
}
export interface HoverLayerProps {
    scene: Scene;
    /** The caller's traces (`points[i].data` refers to these, not to styled copies). */
    data: readonly Trace[];
    measureText?: MeasureText;
    onHover?: (e: HoverEvent) => void;
    onUnhover?: (e: HoverEvent) => void;
    /** plotly `plotly_click`: a click/tap on the plot area that hits at least one point. */
    onClick?: (e: HoverEvent) => void;
    /** Keep the hover through outside taps and drags (`<Plot disableHoverDismiss>`). */
    disableDismiss?: boolean;
    /** With `hovermode: 'x unified'`: keep the hover box's top here, px from the figure's top. By default
     *  it moves up and down with the hovered points. */
    unifiedHoverY?: number;
    /** No hover while set (e.g. during a pan). */
    paused?: boolean;
    /** The hovered cell (not a tap's) or the pinned one changed */
    onCellsChange?: (cells: CellsShown) => void;
    /** One finger dragged on the plot area moves the hover (`touch: 'scrub'`): sideways, or (`'any'`) any way. */
    scrub?: ScrubDirection;
    /** A long press, then a drag, moves the hover (`touch: 'pan'`): which gesture a finger is, shared with the pan */
    longPress?: {
        current: TouchClaim | null;
    };
    /** While a long press scrubs: what's under the finger, magnified, above it. `marksId`: the marks' group's id */
    loupe?: LoupeOptions | null;
    /** The pinned heatmap cell, when the caller keeps it (the hover dock, or the app): drawn, and a click on a cell
     *  only emits `onClick`, unless `onPinnedCellChange` takes the pin. Without it, the layer keeps its own. */
    pinnedCell?: CellRef | null;
    /** The pin a click or tap on a cell (again: `null`), Enter, Escape or a tap elsewhere asks for: the layer's own
     *  (`pinnedCell` unset), or for the caller to keep (`pinnedCell`, the app's) */
    onPinnedCellChange?: (cell: CellRef | null) => void;
    /** The pinned points, when the caller keeps them (the hover dock, in a figure with a heatmap): a mark on each (a dot
     *  in its trace's color, cased in the background's). Hovered points have one too, in a figure with heatmap cells or
     *  with this (fainter while anything's pinned; not a tap's) */
    pinnedPoints?: readonly PointRef[] | null;
    /** A click on a heatmap cell pins it (default; not with `clickmode: 'none'`), and a press picks rows and columns */
    pinCells?: boolean;
    /** A heatmap's picked rows and columns, when the caller keeps them (`null`: none): drawn, and a pick or a release
     *  asks for them (`onPicksChange`; without it, they're the caller's alone). Without them, the layer keeps its own */
    picks?: HeatmapPicks | null;
    onPicksChange?: (picks: HeatmapPicks | null) => void;
    /** A heatmap's row or column hovered on its own changed: a row's band of the y axis's labels (a mouse's), or the
     *  column at a hovered point of a panel under it (a line's) */
    onBandHover?: (band: HeatmapBand | null) => void;
}
/** ms a finger held still takes to become a scrub (`touch: 'pan'`) */
export declare const LONG_PRESS_MS = 350;
/** The loupe: the marks' group to draw (`<SceneSvg marksId>`), its diameter (px; default 96) and magnification
 *  (default 2.5) */
export interface LoupeOptions {
    marksId: string;
    size?: number;
    zoom?: number;
}
export declare function HoverLayer({ scene, data, measureText, onHover, onUnhover, onClick, onCellsChange, disableDismiss, unifiedHoverY, paused, scrub, longPress, loupe, pinnedCell, onPinnedCellChange, pinnedPoints, pinCells, picks, onPicksChange, onBandHover }: HoverLayerProps): import("react/jsx-runtime").JSX.Element;
