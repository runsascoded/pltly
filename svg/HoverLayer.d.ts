import { type Scene } from './scene.js';
import type { MeasureText } from './legend.js';
import type { Trace } from './schema.js';
import { type PlacedEventPoint } from './hover.js';
import { type CellRef } from '../interaction/cells.js';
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
    /** One finger dragged sideways moves the hover (`touch: 'scrub'`). */
    scrub?: boolean;
    /** The pinned heatmap cell, when the caller keeps it (the hover dock): drawn, and a click on a cell only emits
     *  `onClick`. Without it, the layer keeps its own. */
    pinnedCell?: CellRef | null;
    /** A click on a heatmap cell pins it (default; not with `clickmode: 'none'`) */
    pinCells?: boolean;
}
export declare function HoverLayer({ scene, data, measureText, onHover, onUnhover, onClick, disableDismiss, unifiedHoverY, paused, scrub, pinnedCell, pinCells }: HoverLayerProps): import("react/jsx-runtime").JSX.Element;
