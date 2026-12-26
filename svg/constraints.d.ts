/**
 * plotly's `scaleanchor` / `scaleratio` (`plots/cartesian/constraints.ts`, `constrain: 'range'`): axes whose scales
 * (px per unit) keep a ratio. `constraintGroups` collects them; `enforce` widens ranges until each group's scales
 * agree; `dragLinks` is what a drag on a subplot carries along (`dragbox.ts#calcLinks`). Pure.
 */
import { type AxisId, type Layout } from './schema.js';
import type { AxisType } from './ticks.js';
/** Axes constrained together, each with its scale relative to the others' (plotly `_axisConstraintGroups`). */
export type ConstraintGroup = Partial<Record<AxisId, number>>;
/**
 * plotly: constraints.ts#handleDefaults, over the axes in use (`ids`, in plotly's order): an axis's `scaleanchor` is
 * another axis of the same type, not already in its group (no loops); `scaleratio` defaults to 1 (as does 0).
 */
export declare function constraintGroups(layout: Layout, ids: readonly AxisId[], typeOf: (id: AxisId) => AxisType): ConstraintGroup[];
/** plotly: scale_zoom.ts — `range` scaled by `factor` about the point at `fraction` of it (from its start). */
export declare function scaleZoom(range: readonly [number, number], factor: number, fraction: number): [number, number];
/**
 * plotly: constraints.ts#enforce (`constrain: 'range'`, a first draw: no axis `_constraintShrinkable`): in each group,
 * the axes with more px per (scaled) unit than the fewest widen their ranges to match, about their `constraintoward`
 * (default the middle). Returns the new ranges.
 */
export declare function enforce(groups: readonly ConstraintGroup[], axes: Partial<Record<AxisId, {
    range: readonly [number, number];
    length: number;
}>>, layout: Layout): Partial<Record<AxisId, [number, number]>>;
/** What a drag on a subplot carries along (plotly `dragbox.ts#calcLinks`). */
export interface DragLinks {
    /** Axes outside the drag constrained to its x axes (all of its outside links, when `constrained`). */
    x: AxisId[];
    /** Axes outside the drag constrained to its y axes. */
    y: AxisId[];
    /** Whether the drag's x and y axes are constrained to each other (the zoom box keeps the plot's aspect). */
    constrained: boolean;
}
/** plotly: dragbox.ts#calcLinks — for a drag on `xs` / `ys` (its subplot's axes). */
export declare function dragLinks(groups: readonly ConstraintGroup[], xs: readonly AxisId[], ys: readonly AxisId[]): DragLinks;
/** The axes a drag can't move: those with `fixedrange`, and every axis constrained with one (plotly
 *  `constraints.ts#handleDefaults`). */
export declare function fixedAxes(groups: readonly ConstraintGroup[], layout: Layout): Set<AxisId>;
/** plotly: dragbox.ts#zoomAxRanges's linked axes — a zoom to fractions `f0`..`f1` of the dragged axes zooms each linked
 *  axis by as much, about its center. */
export declare function linkedZoom(range: readonly [number, number], f0: number, f1: number): [number, number];
