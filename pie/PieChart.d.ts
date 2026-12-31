/** `<PieChart>`: draws a `pieLayout`, and makes its wedges and legend rows pickable: hovering one (with a mouse or
 *  keyboard focus) makes it active, a click or tap pins it, and a click or tap anywhere else (but a control on the
 *  page: `keepsPin`) unpins it; arrow keys step through them. The active wedge pulls out, the others fade, and a
 *  donut's middle shows its details (a pie with no hole or legend: a tip by the wedge). */
import { type CSSProperties } from 'react';
import type { MeasureText } from '../core/measure.js';
import { type PieFont, type PieLayoutOpts, type PieSlice, type Wedge } from './pie.js';
export interface PieChartProps extends Omit<PieLayoutOpts, 'width' | 'height' | 'font' | 'measure'> {
    slices: readonly PieSlice[];
    /** Px. Default its container's width (measured, so nothing draws until it's known). */
    width?: number;
    /** Px. Needed unless there's a `radius`; with one, it defaults to what the pie and its legend need. */
    height?: number;
    /** Default plotly's family, at 12px. */
    font?: Partial<PieFont>;
    /** Default the canvas's (in a browser); `fontMeasureText` elsewhere. */
    measureText?: MeasureText;
    /** The pinned slice, by label (controlled), and changes to it. */
    pinned?: string | null;
    onPinnedChange?: (label: string | null) => void;
    /** The active slice: the pinned one, else the hovered one. */
    onActiveChange?: (label: string | null) => void;
    /** The other wedges' opacity while one is active. Default `DEFAULT_FADE_OPACITY`. */
    fadeOpacity?: number;
    /** How far the active wedge pulls out, px (keep it within `padding`). Default 6. */
    pull?: number;
    /** A donut's middle, given the active wedge (or none) and the total. Default: the active wedge's label, value (as
     *  `legendValue` has it) and percent; else the total. */
    center?: (active: Wedge | null, total: number) => string[];
    /** A box by the active wedge with its details: its lines (the first bold), or whether to show it. Default: shown
     *  when the pie has no hole and no legend (nowhere else names a wedge whose label is inside it, or left out),
     *  with its label, value (as `legendValue` has it) and percent. */
    tip?: boolean | ((active: Wedge, total: number) => string[]);
    /** Text and leaders. Default `var(--pltly-text, #444)`. */
    color?: string;
    className?: string;
    style?: CSSProperties;
    'aria-label'?: string;
}
/** A pie's wedges, labels and legend, with hover / focus / pin; `width` (else its container's) × `height` px (else as
 *  tall as it needs, with a `radius`). */
export declare function PieChart(props: PieChartProps): import("react/jsx-runtime").JSX.Element;
