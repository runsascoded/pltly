/** Theme → mobile-safe → user layout layers, deep-merging axis objects at each step so e.g. mobile's
 *  `xaxis: { fixedrange: true }` doesn't clobber theme's `xaxis: { gridcolor, … }`. Shared by both
 *  backends, each with its own layout type: `L` is the widest layer's (the user's layout). */
export declare function mergePlotLayouts<L extends object>(...layers: readonly L[]): L;
