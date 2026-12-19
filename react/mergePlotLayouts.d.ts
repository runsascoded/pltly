import type { Layout } from 'plotly.js';
/** Theme → mobile-safe → user layout layers, deep-merging axis objects at each step so e.g. mobile's
 *  `xaxis: { fixedrange: true }` doesn't clobber theme's `xaxis: { gridcolor, … }`. Shared by both
 *  backends. */
export declare function mergePlotLayouts(...layers: Partial<Layout>[]): Partial<Layout>;
