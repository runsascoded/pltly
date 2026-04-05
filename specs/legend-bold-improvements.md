# Legend bold improvements

## Issues

1. **Bold text crowds adjacent LIs**: `font-weight: bold` (700) on the active LI increases text width, pushing neighboring items. On horizontal legends with tight spacing, this causes layout shift.

2. **Bold weight not configurable**: Currently hardcoded to `bold` in `applyLegendBold`. Consumers should be able to set a lighter weight (e.g. `600` or `semi-bold`).

## Proposed fixes

1. Default to `font-weight: 600` (semi-bold) instead of `bold` (700) — less layout shift
2. Add `boldWeight` prop to `<Plot>` (or via `PlotlyProvider` config): `boldWeight?: number | 'bold' | 'normal'`
3. Consider using a different visual indicator that doesn't change text width — e.g. underline, background highlight, or increased letter-spacing on non-bold items to reserve space

## Multi-axis fade on LI hover

Feature request: when hovering an LI on a dual-axis plot, fade the non-associated y-axis. E.g. hovering "Ratio" (y2) would fade y1 axis labels/gridlines, hovering "Car crash deaths" (y1) would fade y2.

This requires knowing which traces map to which axis — could be derived from `trace.yaxis` (`'y2'` etc.) or passed as a prop.
