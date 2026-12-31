/**
 * `<SvgPlot>`'s hover layer: pointer → `hoverPoints` → `hoverLabels` → SVG, with plotly-compatible
 * `onHover` / `onUnhover` events. It owns the pointer state, so a pointer move re-renders only this
 * layer (the `Scene`, marks and legend are untouched).
 *
 * Gestures, matching the plotly backend (`usePlotlyHoverDismiss` + plotly's own handlers):
 * - mouse: moving over the plot area hovers; leaving it (or moving onto the legend, or an
 *   annotation with `captureevents`) unhovers.
 * - touch: a tap on the plot area shows the hover at the tap point (without an `onHover` event,
 *   as plotly's tap-to-click path); a drag/scroll clears it, even when it ends on the plot; a tap
 *   off the plot clears it (`src/interaction/hoverDismiss.ts`, shared with the plotly backend).
 * - touch, `scrub` (`touch: 'scrub'`): one finger dragged mostly sideways from the plot area moves
 *   the hover with it (with `onHover` events), and the hover stays when it lifts. A swipe the
 *   browser takes as a scroll (`pointercancel`), or a second finger, clears it. `scrub: 'any'`: dragged any way (the
 *   page doesn't scroll under it: a non-passive `touchmove`), so the page scrolls only from outside the plot areas.
 * - touch, a long press (`touch: 'pan'`, `longPress`): a finger held still `LONG_PRESS_MS` (a pan hasn't taken it) scrubs
 *   from there, as `scrub`'s, in any direction (the page stays put), and it's no tap or click when it lifts. `loupe`
 *   draws what's under the finger, magnified, above it meanwhile. With `scrub` and `loupe`, a finger held still as long
 *   does the same, the loupe showing until it lifts; one that moves first scrubs without it.
 * - a click or tap on the plot area emits `onClick` with the points it hovers (a drag doesn't).
 *
 * Heatmap cells: the hovered one has an outline (a ring in the font color, cased in the background's, just outside
 * the cell; not a tap's), as has the pinned one (`pltly-heatmap-cell--pinned`; the hovered one's is fainter then). A click or tap
 * on a cell pins it (again unpins); Escape or a click elsewhere unpins, but on a plot area, a legend item or a colorbar
 * (`tapsChart`), or a control on the page (`keepsPin`). A tab stop over the panel takes the keyboard:
 * arrows step the hovered cell (`onHover`), Enter or Space clicks it, Escape clears. Other traces' hovered points in
 * such a figure have a mark (`pltly-point-mark`: a dot in the trace's color, cased in the background's), as have the
 * caller's pinned ones (`pinnedPoints`: the hover dock's). A heatmap's `hovercross`: while a mouse or the keyboard
 * hovers a cell, or a finger's on it (not after it lifts), else while a cell is pinned, the other cells are veiled, but
 * its row and / or column, which carry to the other panels on its axes as bands, the other traces' points there marked
 * (`pltly-point-mark--linked`); a hovered or pinned point there picks the column at it (`hoverCross`). Behind a
 * see-through plot (a themed one's), the casings, the veil, and the loupe, are the page's color (`backdrop.ts`), not
 * plotly's guess (white).
 *
 * A heatmap's picked rows and columns (with `hovercross`; `picks`, the layer's own or the caller's): a row from its band
 * of the y axis's labels (`pltly-pick--row`), a column from a panel under the heatmap on its x axis (a line's; `picks.ts`).
 * A mouse's hover over a row's band crosses it; a click picks the band alone (on a picked one: lets it go), Cmd / Ctrl
 * adds or takes out one, Shift picks the run from the last, and a drag the run it covers (with Cmd / Ctrl: added). A
 * finger's tap on a row's band adds or takes it out (a tap on the line is the line's), and a long press, then a drag,
 * adds the run (the page stays put); a swipe scrolls. The picks show in `hovercross`'s styles (`pickCross`: their
 * union, the rest veiled; a run widens as a whole), a hovered or pinned cross over them, without its own veil. Escape
 * or a tap off the chart lets them go.
 */
import { type ReactNode } from 'react';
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
    /** While a long press scrubs (`longPress`'s, or, with `scrub`, a finger held still `LONG_PRESS_MS`): what's under
     *  the finger, magnified, above it. `marksId`: the marks' group's id */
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
/** ms a finger held still takes to become a scrub (`touch: 'pan'`), or to show the loupe (`touch: 'scrub'`) */
export declare const LONG_PRESS_MS = 350;
/** The loupe: the marks' group to draw (`<SceneSvg marksId>`), its diameter (px; default 96) and magnification
 *  (default 2.5; `{ x, y }`: each axis's, as for a heatmap's cells, thin across and tall: lines and dots stretch with
 *  them); `cells`: heatmaps' cells under the marks, around a point, magnified, `size` px across (a `<use>` can't copy
 *  a canvas's pixels; the `heatmap` module's `HeatmapLoupe`) */
export interface LoupeOptions {
    marksId: string;
    size?: number;
    zoom?: LoupeZoom;
    cells?: (at: {
        x: number;
        y: number;
    }, k: Zoom, size: number) => ReactNode;
}
/** A loupe's magnification: both axes', or each's */
export type LoupeZoom = number | {
    x: number;
    y: number;
};
/** A magnification along each axis */
type Zoom = {
    x: number;
    y: number;
};
export declare function HoverLayer({ scene, data, measureText, onHover, onUnhover, onClick, onCellsChange, disableDismiss, unifiedHoverY, paused, scrub, longPress, loupe, pinnedCell, onPinnedCellChange, pinnedPoints, pinCells, picks, onPicksChange, onBandHover }: HoverLayerProps): import("react/jsx-runtime").JSX.Element;
export {};
