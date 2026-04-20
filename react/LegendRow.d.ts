import type { CSSProperties, ReactNode } from 'react';
export interface LegendRowProps {
    /** Left-anchored content (icons, info buttons) */
    left?: ReactNode;
    /** Center content (legend items — auto-centered) */
    center?: ReactNode;
    /** Right-anchored content (mode toggles, buttons) */
    right?: ReactNode;
    /** Breakpoint (px) below which layout stacks to two rows. Default: 600 */
    breakpoint?: number;
    /** Container width in px (from useContainerWidth or similar). When provided,
     *  drives responsive layout without CSS media/container queries. */
    width?: number;
    /** Gap between center (legend) items. Default: 0 (flush adjacency prevents
     *  hover flicker when crossing item boundaries). Set e.g. '0.25em' for
     *  visual separation if hover continuity isn't needed. */
    gap?: number | string;
    /** Minimum height (px) to reserve before content loads (reduces CLS). Default: 0 */
    minHeight?: number;
    /** Additional CSS class name */
    className?: string;
    /** Additional inline styles on the outer container */
    style?: CSSProperties;
}
/**
 * Below-plot toolbar with 3-slot layout: left icons, centered legend, right controls.
 *
 * **Wide** (>breakpoint): single row. Left/right absolutely positioned, center flexed.
 * **Narrow** (<=breakpoint): stacks to two rows. Row 1: centered legend (wraps).
 * Row 2: left + right content, left-justified.
 *
 * Pass `width` (from `useContainerWidth`) for JS-driven responsive layout,
 * or omit to always use the wide layout (CSS container queries are not yet
 * widely enough supported for library use).
 */
export declare function LegendRow({ left, center, right, breakpoint, width, gap, minHeight, className, style: userStyle, }: LegendRowProps): import("react/jsx-runtime").JSX.Element;
