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

/** Conditionally apply mobile-safe layout on touch devices */
export function autoMobileLayout(): Partial<Layout> {
  return isTouchDevice() ? mobileSafeLayout() : {}
}

/** Conditionally apply mobile-safe config on touch devices */
export function autoMobileConfig(): Partial<Config> {
  return isTouchDevice() ? mobileSafeConfig() : {}
}
