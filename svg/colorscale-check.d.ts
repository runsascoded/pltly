/** plotly: components/colorscale/scales.ts, by name (`colorscale.test.ts` keeps it in step with `COLORSCALES`). */
export declare const COLORSCALE_NAMES: readonly ["Greys", "YlGnBu", "Greens", "YlOrRd", "Bluered", "RdBu", "Reds", "Blues", "Picnic", "Rainbow", "Portland", "Jet", "Hot", "Blackbody", "Earth", "Electric", "Viridis", "Cividis"];
/** plotly: scales.ts#isValidScaleArray — from 0 to 1, in order, every color one we can read. */
export declare function isValidScaleArray(scl: unknown): scl is [number, string][];
/** Whether `scl` is a scale `colorscaleOf` reads (not its RdBu fallback). */
export declare function isColorScale(scl: unknown): boolean;
