import type { CSSProperties } from 'react'

/**
 * Recommended styles for custom legend containers to avoid hover dead zones.
 *
 * Uses padding on items instead of gap on container, so hover targets are
 * contiguous (no flash when sweeping the cursor across legend items).
 */
export const legendContainerStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  // No gap — items are flush, hover targets contiguous
}

/**
 * Recommended styles for individual legend items. Padding replaces gap
 * so the hover target covers the full inter-item space.
 */
export const legendItemStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.25em',
  padding: '0 0.4em',
  cursor: 'pointer',
  userSelect: 'none',
  WebkitUserSelect: 'none',
}

/**
 * CSS string for injection via `<style>` or a CSS-in-JS solution.
 * Equivalent to the style objects above but as a raw CSS string.
 */
export const legendCSS = `\
.pltly-legend {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
}
.pltly-legend-item {
  display: inline-flex;
  align-items: center;
  gap: 0.25em;
  padding: 0 0.4em;
  cursor: pointer;
  user-select: none;
  -webkit-user-select: none;
}
`

/** CSS class names for consumers who prefer className-based styling */
export const legendClassNames = {
  container: 'pltly-legend',
  item: 'pltly-legend-item',
} as const
