/**
 * Gap detection and segment splitting.
 *
 * Reference: ~/c/awair/www/src/hooks/useDataAggregation.ts (gap marker logic)
 */
/**
 * Detect gaps in data where interpolation should be broken.
 * Returns indices where gaps start.
 */
export function detectGaps(data, getX, threshold) {
    const gaps = [];
    for (let i = 1; i < data.length; i++) {
        const dx = getX(data[i]) - getX(data[i - 1]);
        if (dx > threshold) {
            gaps.push(i);
        }
    }
    return gaps;
}
/**
 * Split data array at gap indices, returning segments.
 */
export function splitAtGaps(data, gapIndices) {
    if (gapIndices.length === 0) {
        return [data];
    }
    const segments = [];
    let start = 0;
    for (const gapIdx of gapIndices) {
        if (gapIdx > start) {
            segments.push(data.slice(start, gapIdx));
        }
        start = gapIdx;
    }
    if (start < data.length) {
        segments.push(data.slice(start));
    }
    return segments;
}
//# sourceMappingURL=gaps.js.map