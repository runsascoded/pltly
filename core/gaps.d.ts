/**
 * Gap detection and segment splitting.
 *
 * Reference: ~/c/awair/www/src/hooks/useDataAggregation.ts (gap marker logic)
 */
/**
 * Detect gaps in data where interpolation should be broken.
 * Returns indices where gaps start.
 */
export declare function detectGaps<T>(data: T[], getX: (d: T) => number, threshold: number): number[];
/**
 * Split data array at gap indices, returning segments.
 */
export declare function splitAtGaps<T>(data: T[], gapIndices: number[]): T[][];
//# sourceMappingURL=gaps.d.ts.map