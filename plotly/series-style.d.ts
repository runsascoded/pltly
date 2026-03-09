/**
 * Visual distinction strategies for multiple series sharing a base color.
 * E.g. multiple devices, regions, or cohorts on the same chart.
 */
export type SeriesStrategy = 'hsl-nudge' | 'dash' | 'none';
export interface HslConfig {
    hueStep?: number;
    saturationStep?: number;
    lightnessStep?: number;
}
export interface SeriesStyleConfig {
    strategy: SeriesStrategy;
    hslConfig?: HslConfig;
}
export interface LineProps {
    color: string;
    dash?: string;
}
/**
 * Compute line props (color, dash) for a series at the given index.
 * Offsets are symmetric around 0: for 3 series, offsets are [-1, 0, 1].
 */
export declare function getSeriesLineProps(baseColor: string, seriesIdx: number, totalSeries: number, config: SeriesStyleConfig): LineProps;
//# sourceMappingURL=series-style.d.ts.map