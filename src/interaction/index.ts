/**
 * Headless interaction core shared by the plotly and SVG backends (`specs/svg-backend.md`,
 * "Architecture: three layers"): fade/solo targets, legend hover state, active/pinned state, and
 * outside-click dismiss, hover dismissal.
 */
export * from './fade'
export * from './legend-targets'
export * from './tap'
export * from './useHoverTrace'
export * from './useActiveTrace'
export * from './useOutsideDismiss'
export * from './hoverDismiss'
export * from './cells'
