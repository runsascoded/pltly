/** Linear interpolation clamped to [minV, maxV] range */
export function lerp(width: number, minW: number, maxW: number, minV: number, maxV: number): number {
  if (maxW === minW) return minV
  const t = Math.max(0, Math.min(1, (width - minW) / (maxW - minW)))
  return minV + t * (maxV - minV)
}

/** Abbreviated year ticks for narrow screens: 2024 → '24, at -45°.
 *  @deprecated `yearTicks` shows as many years as fit, unrotated. */
export function narrowYearTicks(years: number[]): { tickmode: 'array', tickvals: string[], ticktext: string[], tickangle: number } {
  return {
    tickmode: 'array',
    tickvals: years.map(y => `${y}-01-01`),
    ticktext: years.map(y => `'${String(y).slice(2)}`),
    tickangle: -45,
  }
}

type MarginObj = { t: number, r: number, b: number, l: number }

/** Width-adaptive margins; uses `narrow` overrides when `width` < `threshold` (default 600) */
export function responsiveMargins(
  width: number,
  defaults: MarginObj,
  narrow?: Partial<MarginObj>,
  threshold = 600,
): MarginObj {
  if (width >= threshold || !narrow) return defaults
  return { ...defaults, ...narrow }
}
