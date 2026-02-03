/**
 * Utilities for flattening nested AggregatedPoint format to flat fields.
 *
 * Many consumers expect flat `{metric}_avg`, `{metric}_stddev` fields
 * rather than nested `metrics: { [metric]: { mean, stddev, ... } }`.
 */
import type { AggregatedPoint } from './aggregate';
export interface FlatAggregatedPoint {
    /** Window start x-value */
    x: number;
    /** Window end x-value */
    xEnd: number;
    /** Whether this is a gap marker */
    isGap?: boolean;
    /** Total count across all metrics (uses first metric's count) */
    count: number;
    /** Dynamic keys: {metric}_avg, {metric}_stddev, {metric}_min, {metric}_max */
    [key: string]: number | boolean | null | undefined;
}
/**
 * Flatten a single aggregated point's metrics to `{metric}_avg`, `{metric}_stddev`, etc.
 */
export declare function flattenPoint(point: AggregatedPoint, metrics: string[]): FlatAggregatedPoint;
/**
 * Flatten an array of aggregated points.
 */
export declare function flattenAll(data: AggregatedPoint[], metrics: string[]): FlatAggregatedPoint[];
/**
 * Convert flat point back to nested AggregatedPoint format.
 */
export declare function unflattenPoint(point: FlatAggregatedPoint, metrics: string[]): AggregatedPoint;
/**
 * Convert flat points array back to nested AggregatedPoint format.
 */
export declare function unflattenAll(data: FlatAggregatedPoint[], metrics: string[]): AggregatedPoint[];
export interface FlatDateAggregatedPoint {
    /** Window start as Date */
    timestamp: Date;
    /** Whether this is a gap marker */
    isGap?: boolean;
    /** Total count across all metrics */
    count: number;
    /** Dynamic keys: {metric}_avg, {metric}_stddev, {metric}_min, {metric}_max */
    [key: string]: number | boolean | Date | null | undefined;
}
/**
 * Flatten an aggregated point with Date timestamp.
 */
export declare function flattenDatePoint(point: AggregatedPoint, metrics: string[]): FlatDateAggregatedPoint;
/**
 * Flatten an array of aggregated points with Date timestamps.
 */
export declare function flattenDateAll(data: AggregatedPoint[], metrics: string[]): FlatDateAggregatedPoint[];
//# sourceMappingURL=flatten.d.ts.map