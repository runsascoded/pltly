import React from 'react';
import type { CSSProperties } from 'react';
import type { CustomHoverState, HoverGroup } from './useCustomHover';
export interface HoverBoxProps {
    state: CustomHoverState;
    children: (groups: HoverGroup[], x: string | number) => React.ReactNode;
    /** Offset from hover position. Default: { x: 10, y: 0 } */
    offset?: {
        x: number;
        y: number;
    };
    /** CSS class for the outer container */
    className?: string;
    /** Inline styles for the outer container */
    style?: CSSProperties;
}
/**
 * Positioned hover box that renders near the Plotly hover location.
 * Handles viewport-aware flipping and dark/light theme via CSS variables.
 *
 * Style with CSS variables:
 * - `--pltly-hover-bg` (default: `rgba(26, 26, 46, 0.95)`)
 * - `--pltly-hover-border` (default: `#555`)
 * - `--pltly-hover-color` (default: `#eee`)
 */
export declare function HoverBox({ state, children, offset, className, style }: HoverBoxProps): import("react/jsx-runtime").JSX.Element | null;
//# sourceMappingURL=HoverBox.d.ts.map