/** Linear interpolation clamped to [minV, maxV] range */
export function lerp(width, minW, maxW, minV, maxV) {
    if (maxW === minW)
        return minV;
    const t = Math.max(0, Math.min(1, (width - minW) / (maxW - minW)));
    return minV + t * (maxV - minV);
}
/** Abbreviated year ticks for narrow screens: 2024 → '24, at -45°.
 *  @deprecated `yearTicks` shows as many years as fit, unrotated. */
export function narrowYearTicks(years) {
    return {
        tickmode: 'array',
        tickvals: years.map(y => `${y}-01-01`),
        ticktext: years.map(y => `'${String(y).slice(2)}`),
        tickangle: -45,
    };
}
/** Width-adaptive margins; uses `narrow` overrides when `width` < `threshold` (default 600) */
export function responsiveMargins(width, defaults, narrow, threshold = 600) {
    if (width >= threshold || !narrow)
        return defaults;
    return { ...defaults, ...narrow };
}
