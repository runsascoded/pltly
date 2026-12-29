import React from 'react';
import type { CSSProperties } from 'react';
import type { PlotTheme } from '../core/theme.js';
import type { CustomHoverState, HoverGroup, HoverTrace } from './useCustomHover.js';
export interface HoverBoxProps<T extends object = HoverTrace> {
    state: CustomHoverState<T>;
    children: (groups: HoverGroup<T>[], x: string | number) => React.ReactNode;
    /** Offset from hover position. Default: { x: 10, y: 0 } */
    offset?: {
        x: number;
        y: number;
    };
    /** CSS class for the outer container */
    className?: string;
    /** Inline styles for the outer container */
    style?: CSSProperties;
    /** Its colors' defaults (the plot's `theme`, if it has its own). Default: the page's, light or dark (`useTheme`:
     *  `<html data-theme>`, else `prefers-color-scheme`), as `<Plot>`'s hover boxes take them */
    theme?: PlotTheme;
}
/**
 * Positioned hover box that renders near the Plotly hover location.
 * Handles viewport-aware flipping; its colors follow the page's light or dark theme (`theme`).
 *
 * Style with CSS variables:
 * - `--pltly-hover-bg` (default: the theme's background)
 * - `--pltly-hover-border` (default: its text color, at 30%)
 * - `--pltly-hover-color` (default: the theme's text color)
 */
export declare function HoverBox<T extends object = HoverTrace>({ state, children, offset, className, style, theme: themeProp }: HoverBoxProps<T>): import("react/jsx-runtime").JSX.Element | null;
