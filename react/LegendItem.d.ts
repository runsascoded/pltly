import React from 'react';
import type { CSSProperties, ReactNode } from 'react';
import type { LegendTarget } from '../interaction/legend-targets.js';
export type LegendSwatchType = 'box' | 'line' | 'icon';
/** A part's event, as `onTarget` gets it: the swatch or the label, hovered, left or clicked (or, from the keyboard,
 *  focused, blurred, Enter / Space on the label, Shift+Enter / Space on the swatch) */
export type LegendTargetHandler = (target: LegendTarget, kind: 'click' | 'hover' | 'unhover') => void;
export interface LegendItemProps {
    /** Swatch type: colored square, horizontal stroke, or custom icon. Default: 'box' */
    type?: LegendSwatchType;
    /** Swatch color */
    color: string;
    /** Text label */
    label: string;
    /** Whether this item is the active (highlighted/soloed) trace */
    active?: boolean;
    /** Whether this item should appear faded (non-active when another is active) */
    faded?: boolean;
    /** Whether this item is pinned (its `aria-pressed`); leave it unset for an item that can't be */
    pinned?: boolean;
    /** Toggled off: the swatch hollow (a box outlined, a line dotted), as the plot legends draw it. With no `pinned`, its
     *  `aria-pressed` is whether it's shown; with one, its accessible name ends ", hidden" */
    hidden?: boolean;
    /** Custom icon (used when type='icon') */
    icon?: ReactNode;
    /** Each part's events (`legend.swatch` / `legend.label`'s split): the swatch and the label get their own hover and
     *  click. With it the item is a tab stop (`tabIndex`), unless `tabIndex` says otherwise. */
    onTarget?: LegendTargetHandler;
    /** Click handler (the whole item) */
    onClick?: () => void;
    /** Mouse enter handler */
    onMouseEnter?: () => void;
    /** Mouse leave handler */
    onMouseLeave?: () => void;
    /** Pointer enter handler (prefer over onMouseEnter for touch-awareness) */
    onPointerEnter?: (e: React.PointerEvent) => void;
    /** Pointer leave handler */
    onPointerLeave?: (e: React.PointerEvent) => void;
    /** Default 0 with `onClick` or `onTarget` (a tab stop), else not focusable; -1 for a roving tab stop */
    tabIndex?: number;
    /** Additional CSS class name */
    className?: string;
    /** Additional inline styles */
    style?: CSSProperties;
}
/**
 * Legend swatch + label for use in `<LegendRow>` or standalone custom legends.
 *
 * Supports box (colored square), line (horizontal stroke), or custom icon swatches.
 * State props (`active`, `faded`, `pinned`, `hidden`) control visual appearance. With `onTarget`, the swatch and the
 * label each take their own hover and click; from the keyboard, focus hovers the label, Enter / Space click it, and
 * Shift+Enter / Space click the swatch.
 */
export declare function LegendItem({ type, color, label, active, faded, pinned, hidden, icon, onTarget, onClick, onMouseEnter, onMouseLeave, onPointerEnter, onPointerLeave, tabIndex, className, style: userStyle, }: LegendItemProps): import("react/jsx-runtime").JSX.Element;
