/**
 * The hover dock (`hover: 'dock'`, both backends' `<Plot>`): the numbers at the hovered or pinned x, in a panel under
 * the chart, in place of the box over it. The box sits nearest the data and hides some of it; the dock hides nothing,
 * keeps its place when pinned, and suits phones, where a box would sit under the thumb. `hover: 'auto'` docks on
 * devices with no hover (`(hover: none)`) and keeps the box with a mouse.
 *
 * - **Rows**: the chart's table (`figureTable`) at that x: a row per series with a value there (a swatch in its color,
 *   its name, the value as its hover formats it), in the legend's order (a stack top-first), and the Total over a
 *   stack. `dock.render` replaces them and their head.
 * - **Hover shows, click pins**: a pinned x stays while the pointer moves elsewhere (as a pinned legend item does),
 *   until a click on it again, its ×, Escape, or a click anywhere but the chart's plot areas, legend items,
 *   colorbars and controls, the dock (`tapsChart`), and the page's controls (`keepsPin`): on the page around the chart,
 *   or on its margins, tick labels or padding.
 * - **Touch**: hover is ignored; a tap pins, and a scrub (`touch: 'scrub'`, or `'pan'`'s long press) moves the pin.
 * - **The app's pin**: a pin, unpin or scrub asks `onPinnedXChange` (a heatmap's: `onPinnedCellChange`,
 *   `onPinnedPointsChange`); with `pinnedX` (`pinnedCell`, `pinnedPoints`) the app keeps it, and the dock shows the
 *   app's.
 * - **Heatmaps**: a cell, not an x: its x, y, z and text (`DockCell`), the hovered one's and the pinned one's
 *   (`readout.cells`, to compare; by default the pinned one shows over the hovered one). A tap pins, and a scrub moves
 *   the hovered cell, not the pin, so a phone can compare too. On the SVG backend the plot outlines both
 *   (`pinnedCell`). Other traces' points in such a figure (a line in a panel under it) are points too, not an x: the
 *   event's (`readout.points`), its first one's text as the head, a row for each one's y. A tap on either kind pins it
 *   in place of the other kind's pin, a scrub along a line moves the pin (as in a chart without a heatmap), and a
 *   hovered one of either kind shows over the other kind's pin.
 * - **A fixed height** (`--pltly-dock-height`, about 4 lines), scrolling inside, so the page under it doesn't move.
 *   With nothing hovered or pinned it shows `dock.rest` (the latest numbers, a summary), else a hint.
 *
 * Class names to find the parts by (`pltly-dock`, `-head`, `-rows`, `-row`, `-swatch`, `-unpin`, `-rest`); custom
 * properties to theme it: `--pltly-dock-height`, `--pltly-dock-border`.
 *
 * `hover: 'float'`: the same readout in a panel over the chart, not under it: at its top or bottom edge, on the side
 * away from the pointer (or finger), as tall as its rows (up to `--pltly-dock-height`), on the page's background
 * (`--pltly-dock-bg`), and only while something's hovered or pinned. It sticks to the screen's edge while the chart
 * runs past it (`position: sticky`), so a chart taller than the screen shows it too (`.pltly-float`, `[data-side]`).
 */
import { type CSSProperties, type ReactNode, type RefObject } from 'react';
import { type TableCell, type TableLayout, type TableTrace } from '../core/table-row.js';
import { type CellRef, type CellsShown, type PointRef } from '../interaction/cells.js';
export type { PointRef };
import type { CustomHoverHandlers } from './plot-props.js';
export type HoverPlacement = 'box' | 'dock' | 'float' | 'auto';
export interface DockRow {
    name: string;
    value: TableCell;
    /** As the dock shows it (the series' hover format) */
    text: string;
    /** Its swatch; `null` for none (a Total, per-point colors) */
    color: string | null;
}
export interface DockReadout {
    /** The x value (a horizontal bar chart's y), as plotted */
    x: TableCell;
    /** As the dock's head shows it (`dock.formatX`) */
    label: string;
    /** Each series with a value at `x`, then the Total over a stack */
    rows: DockRow[];
    pinned: boolean;
    /** A heatmap's: the hovered cell and the pinned one (`x`, `label` and `rows` are the pinned one's, else the hovered
     *  one's), to compare */
    cells?: {
        hovered: DockCell | null;
        pinned: DockCell | null;
    };
    /** In a figure with a heatmap, another trace's points under the pointer or finger (a line's, in a panel under it),
     *  in place of cells: `label` is the first one's `text` (its lines joined by " · "), else its x; `rows`, each one's
     *  y */
    points?: DockPoint[];
}
/** In a figure with a heatmap, a point of another trace, as the dock reads it from `data` */
export interface DockPoint {
    trace: number;
    /** Its index in the trace's data */
    index: number;
    /** Its trace's `name` (else plotly's "trace 3") */
    name: string;
    x: TableCell;
    y: TableCell;
    /** Its `hovertext`, else `text` */
    text?: string;
}
/** A heatmap's cell, as the dock reads it from `data` */
export interface DockCell extends CellRef {
    /** Its trace's `name` */
    name: string;
    x: TableCell;
    y: TableCell;
    /** `null` in a gap */
    z: number | null;
    /** Its `hovertext`, else `text` */
    text?: string;
    /** As the dock's head shows it: `text` (its lines joined by " · "), else "x, y" (x by `formatX`) */
    label: string;
}
export interface HoverDockOptions {
    /** What the dock shows with nothing hovered or pinned, e.g. the latest numbers or the view's totals. Default: a hint
     *  ("Hover over the chart for its numbers; click to pin them", or "Tap …" without hover) */
    rest?: ReactNode;
    /** Its content for a hovered or pinned x (or cell), in place of the head and rows: the head's text is `readout.label`
     *  (a heatmap's, `readout.cells.pinned` / `.hovered`'s `label`). Only the × to unpin stays, at the top right while
     *  pinned (`.pltly-dock[data-pinned]`): leave room for it */
    render?: (readout: DockReadout) => ReactNode;
    /** The x value in the dock's head. Default: as plotted */
    formatX?: (x: TableCell) => string;
    className?: string;
    style?: CSSProperties;
}
/** What `useHoverDock` takes of `<Plot>`'s props */
export interface HoverDockProps {
    data: readonly TableTrace[];
    layout?: TableLayout;
    hover?: HoverPlacement;
    dock?: HoverDockOptions;
    /** An app's own `customHover`: no dock */
    customHover?: CustomHoverHandlers;
    /** Docked, a heatmap's: the hovered cell (a mouse's, a scrub's) or the pinned one changed, as the readout shows them */
    onCellsChange?: (cells: CellsShown) => void;
    /** Docked, a heatmap's pinned cell, when the app keeps it: the readout and the plot show it, and a pin or unpin (a
     *  tap, ×, Escape, a tap elsewhere) asks for one (`onPinnedCellChange`), so a pin the app moves (to the same day,
     *  when its cells re-lay out) holds. Without it, the dock keeps its own, and `onPinnedCellChange` follows it */
    pinnedCell?: CellRef | null;
    onPinnedCellChange?: (cell: CellRef | null) => void;
    /** The same for the pinned points (another trace's, in a figure with a heatmap: a line's), which a tap pins in
     *  place of a cell, and a scrub moves */
    pinnedPoints?: readonly PointRef[] | null;
    onPinnedPointsChange?: (points: readonly PointRef[] | null) => void;
    /** Docked, a chart without a heatmap: the pinned x (a horizontal bar chart's y), as its table has it (`pointX`: a
     *  date as plotly's string; a `Date` given here is read so), when the app keeps it: the readout shows it, and a pin,
     *  unpin or scrub (a click or tap, ×, Escape, a click elsewhere) asks for one (`onPinnedXChange`). `null`: none.
     *  Without it, the dock keeps its own, and `onPinnedXChange` follows it */
    pinnedX?: TableCell | Date;
    onPinnedXChange?: (x: TableCell) => void;
    /** The dock's × (it lets the app's other pins go too: a heatmap's picked rows and columns) */
    onUnpin?: () => void;
}
export interface HoverDock {
    /** Docked: the handlers both backends take as `customHover` (events only, no box) */
    customHover?: CustomHoverHandlers;
    /** The hover mode the dock reads events in: `'closest'` for horizontal bars (the bar under the pointer; the SVG
     *  backend has no `'y'`) */
    hovermode: 'x' | 'closest';
    /** The dock, for under the chart; `null` when not docked */
    node: ReactNode;
    /** The chart with its dock: under it, or (`'float'`) over it */
    place: (plot: ReactNode) => ReactNode;
    /** Docked: the pinned heatmap cell, for the plot's outline (`<SvgPlot pinnedCell>`) */
    pinnedCell?: CellRef | null;
    /** Docked, in a figure with a heatmap: the pinned points, for the plot's marks (`<SvgPlot pinnedPoints>`) */
    pinnedPoints?: readonly PointRef[] | null;
}
export declare function useHoverDock({ data, layout, hover, dock, customHover, onCellsChange, onUnpin, ...pins }: HoverDockProps, container: RefObject<HTMLElement | null>): HoverDock;
