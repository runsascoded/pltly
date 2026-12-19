/** Theme → mobile-safe → user layout layers, deep-merging axis objects at each step so e.g. mobile's
 *  `xaxis: { fixedrange: true }` doesn't clobber theme's `xaxis: { gridcolor, … }`. Shared by both
 *  backends. */
export function mergePlotLayouts(...layers) {
    const AXIS_KEYS = ['xaxis', 'yaxis', 'xaxis2', 'yaxis2'];
    const mergeLayer = (a, b) => {
        const out = { ...a, ...b };
        for (const k of AXIS_KEYS) {
            if (a[k] && b[k]) {
                out[k] = { ...a[k], ...b[k] };
            }
        }
        return out;
    };
    return layers.reduce(mergeLayer, {});
}
