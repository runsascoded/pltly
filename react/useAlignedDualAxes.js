import { useMemo } from 'react';
import { alignDualAxes } from '../plotly/dual-axis';
/**
 * React convenience hook wrapping `alignDualAxes`. Auto-computes ranges
 * from value arrays. Returns `null` if alignment can't be computed
 * (empty arrays, equal min/max, etc.) — caller should use Plotly defaults.
 */
export function useAlignedDualAxes(options) {
    const { values1, values2, density, height, minTicks, maxTicks, includeZero } = options;
    return useMemo(() => {
        if (values1.length === 0 || values2.length === 0)
            return null;
        const finite1 = values1.filter(isFinite);
        const finite2 = values2.filter(isFinite);
        if (finite1.length === 0 || finite2.length === 0)
            return null;
        const min1 = Math.min(...finite1);
        const max1 = Math.max(...finite1);
        const min2 = Math.min(...finite2);
        const max2 = Math.max(...finite2);
        if (min1 === max1 || min2 === max2)
            return null;
        const opts = {
            range1: [min1, max1],
            range2: [min2, max2],
            density,
            height,
            minTicks,
            maxTicks,
            includeZero,
        };
        return alignDualAxes(opts);
    }, [values1, values2, density, height, minTicks, maxTicks, includeZero]);
}
//# sourceMappingURL=useAlignedDualAxes.js.map