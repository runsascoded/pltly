/**
 * Headless interaction core shared by the plotly and SVG backends (`specs/svg-backend.md`,
 * "Architecture: three layers"): fade/solo targets, legend hover state, active/pinned state, and
 * outside-click dismiss, hover dismissal.
 */
export * from './fade.js';
export * from './legend-targets.js';
export * from './tap.js';
export * from './useHoverTrace.js';
export * from './useActiveTrace.js';
export * from './useOutsideDismiss.js';
export * from './hoverDismiss.js';
export * from './cells.js';
