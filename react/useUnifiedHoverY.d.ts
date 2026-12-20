import { type RefObject } from 'react';
/**
 * Plotly backend of `<Plot unifiedHoverY>`: keeps the unified hover box's top at `y` px from the
 * figure's top. plotly sets the box's `transform` attribute on every move; a CSS `transform` wins
 * over it, so each change is corrected before it's painted.
 */
export declare function useUnifiedHoverY(ref: RefObject<HTMLElement | null>, y: number | undefined): void;
