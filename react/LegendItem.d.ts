import React from 'react';
import type { CSSProperties, ReactNode } from 'react';
export type LegendSwatchType = 'box' | 'line' | 'icon';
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
    /** Whether this item is pinned */
    pinned?: boolean;
    /** Custom icon (used when type='icon') */
    icon?: ReactNode;
    /** Click handler */
    onClick?: () => void;
    /** Mouse enter handler */
    onMouseEnter?: () => void;
    /** Mouse leave handler */
    onMouseLeave?: () => void;
    /** Pointer enter handler (prefer over onMouseEnter for touch-awareness) */
    onPointerEnter?: (e: React.PointerEvent) => void;
    /** Pointer leave handler */
    onPointerLeave?: (e: React.PointerEvent) => void;
    /** Additional CSS class name */
    className?: string;
    /** Additional inline styles */
    style?: CSSProperties;
}
/**
 * Legend swatch + label for use in `<LegendRow>` or standalone custom legends.
 *
 * Supports box (colored square), line (horizontal stroke), or custom icon swatches.
 * State props (`active`, `faded`, `pinned`) control visual appearance.
 */
export declare function LegendItem({ type, color, label, active, faded, pinned, icon, onClick, onMouseEnter, onMouseLeave, onPointerEnter, onPointerLeave, className, style: userStyle, }: LegendItemProps): import("react/jsx-runtime").JSX.Element;
//# sourceMappingURL=LegendItem.d.ts.map