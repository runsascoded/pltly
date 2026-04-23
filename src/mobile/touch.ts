/**
 * Mobile touch fixes for Plotly.
 *
 * On touch devices, Plotly's `touchstart` handler calls `preventDefault()`,
 * blocking native page scroll. `fixedrange` alone prevents axis changes but
 * Plotly still captures touch — only `dragmode: false` skips `preventDefault()`
 * entirely. See plotly.js#2844 and plotly.js#3252 (open since 2018/2019).
 */

import type { Config, Layout } from 'plotly.js'

/** Plotly config overrides that allow native touch scrolling */
export function mobileSafeConfig(): Partial<Config> {
  return { scrollZoom: false, displayModeBar: false, doubleClick: false, doubleClickDelay: 0 }
}

/** Plotly layout overrides that allow native touch scrolling */
export function mobileSafeLayout(): Partial<Layout> {
  return {
    dragmode: false,
    xaxis: { fixedrange: true },
    yaxis: { fixedrange: true },
  }
}

/** Detect touch-primary device (no hover capability) */
export function isTouchDevice(): boolean {
  return typeof window !== 'undefined' && !window.matchMedia('(hover: hover)').matches
}

/** Conditionally apply mobile-safe layout on touch devices.
 *  Pass `isTouch` from a reactive source (e.g. `useMatchMedia('(hover: hover)')`)
 *  to follow live changes; defaults to a one-shot `isTouchDevice()` check. */
export function autoMobileLayout(isTouch: boolean = isTouchDevice()): Partial<Layout> {
  return isTouch ? mobileSafeLayout() : {}
}

/** Conditionally apply mobile-safe config on touch devices.
 *  Pass `isTouch` from a reactive source (e.g. `useMatchMedia('(hover: hover)')`)
 *  to follow live changes; defaults to a one-shot `isTouchDevice()` check. */
export function autoMobileConfig(isTouch: boolean = isTouchDevice()): Partial<Config> {
  return isTouch ? mobileSafeConfig() : {}
}
