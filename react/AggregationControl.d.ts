/**
 * UI control for window selection and smoothing.
 *
 * Reference: ~/c/awair/www/src/components/AggregationControl.tsx
 */
import { WindowConfig } from '../core/windows';
export interface AggregationControlProps {
    /** Current window */
    window: WindowConfig;
    /** Available windows */
    validWindows: WindowConfig[];
    /** Callback when window changes */
    onWindowChange: (window: WindowConfig | 'auto') => void;
    /** Whether auto mode is active */
    isAuto: boolean;
    /** Target px per point options */
    pxOptions?: number[];
    /** Current px per point (for auto mode) */
    targetPx?: number;
    /** Callback when px changes */
    onTargetPxChange?: (px: number) => void;
    /** Smoothing window size (0 = disabled) */
    smoothingSize?: number;
    /** Callback when smoothing changes */
    onSmoothingChange?: (size: number) => void;
    /** Smoothing options */
    smoothingOptions?: WindowConfig[];
    /** Additional className */
    className?: string;
}
export declare function AggregationControl({ window, validWindows, onWindowChange, isAuto, pxOptions, targetPx, onTargetPxChange, smoothingSize, onSmoothingChange, smoothingOptions, className, }: AggregationControlProps): JSX.Element;
//# sourceMappingURL=AggregationControl.d.ts.map