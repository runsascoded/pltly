/**
 * Mobile touch fixes for Plotly.
 *
 * On touch devices, Plotly's `touchstart` handler calls `preventDefault()`,
 * blocking native page scroll. `fixedrange` alone prevents axis changes but
 * Plotly still captures touch — only `dragmode: false` skips `preventDefault()`
 * entirely. See plotly.js#2844 and plotly.js#3252 (open since 2018/2019).
 */
import type { Config, Layout } from 'plotly.js';
/** Plotly config overrides that allow native touch scrolling */
export declare function mobileSafeConfig(): Partial<Config>;
/** Plotly layout overrides that allow native touch scrolling */
export declare function mobileSafeLayout(): Partial<Layout>;
/** Detect touch-primary device (no hover capability) */
export declare function isTouchDevice(): boolean;
/** Conditionally apply mobile-safe layout on touch devices.
 *  Pass `isTouch` from a reactive source (e.g. `useMatchMedia('(hover: hover)')`)
 *  to follow live changes; defaults to a one-shot `isTouchDevice()` check. */
export declare function autoMobileLayout(isTouch?: boolean): Partial<Layout>;
/** Conditionally apply mobile-safe config on touch devices.
 *  Pass `isTouch` from a reactive source (e.g. `useMatchMedia('(hover: hover)')`)
 *  to follow live changes; defaults to a one-shot `isTouchDevice()` check. */
export declare function autoMobileConfig(isTouch?: boolean): Partial<Config>;
