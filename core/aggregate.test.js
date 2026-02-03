import { describe, it, expect } from 'vitest';
import { aggregate } from './aggregate';
const getX = (d) => d.x;
const getValue = (d) => d.value;
describe('aggregate', () => {
    it('returns empty array for empty input', () => {
        const result = aggregate([], {
            getX,
            metrics: ['value'],
            getValue,
            windowSize: 10,
        });
        expect(result).toEqual([]);
    });
    it('aggregates data into windows', () => {
        const data = [
            { x: 0, value: 10 },
            { x: 1, value: 20 },
            { x: 2, value: 30 },
            { x: 10, value: 40 },
            { x: 11, value: 50 },
        ];
        const result = aggregate(data, {
            getX,
            metrics: ['value'],
            getValue,
            windowSize: 10,
        });
        expect(result.length).toBe(2);
        // First window: x=0,1,2 -> values 10,20,30
        expect(result[0].x).toBe(0);
        expect(result[0].xEnd).toBe(10);
        expect(result[0].metrics.value.mean).toBe(20); // (10+20+30)/3
        expect(result[0].metrics.value.count).toBe(3);
        expect(result[0].metrics.value.min).toBe(10);
        expect(result[0].metrics.value.max).toBe(30);
        // Second window: x=10,11 -> values 40,50
        expect(result[1].x).toBe(10);
        expect(result[1].xEnd).toBe(20);
        expect(result[1].metrics.value.mean).toBe(45); // (40+50)/2
        expect(result[1].metrics.value.count).toBe(2);
    });
    it('computes population stddev correctly', () => {
        const data = [
            { x: 0, value: 2 },
            { x: 1, value: 4 },
            { x: 2, value: 4 },
            { x: 3, value: 4 },
            { x: 4, value: 5 },
            { x: 5, value: 5 },
            { x: 6, value: 7 },
            { x: 7, value: 9 },
        ];
        const result = aggregate(data, {
            getX,
            metrics: ['value'],
            getValue,
            windowSize: 100, // Single window
        });
        expect(result.length).toBe(1);
        // Mean = 40/8 = 5
        // Variance = ((2-5)² + (4-5)² + ... + (9-5)²) / 8 = (9+1+1+1+0+0+4+16)/8 = 32/8 = 4
        // Stddev = 2
        expect(result[0].metrics.value.mean).toBe(5);
        expect(result[0].metrics.value.stddev).toBe(2);
    });
    it('inserts gap markers when data has large gaps', () => {
        const data = [
            { x: 0, value: 10 },
            { x: 5, value: 20 },
            // Gap here: next window would be at 50, which is > 3 * windowSize from 10
            { x: 50, value: 30 },
            { x: 55, value: 40 },
        ];
        const result = aggregate(data, {
            getX,
            metrics: ['value'],
            getValue,
            windowSize: 10,
            gapThreshold: 3,
        });
        // Should have 3 items: window at 0, gap marker, window at 50
        expect(result.length).toBe(3);
        expect(result[0].isGap).toBeUndefined();
        expect(result[1].isGap).toBe(true);
        expect(result[2].isGap).toBeUndefined();
    });
    it('handles null/NaN values', () => {
        const data = [
            { x: 0, value: 10 },
            { x: 1, value: null },
            { x: 2, value: NaN },
            { x: 3, value: 30 },
        ];
        const result = aggregate(data, {
            getX: d => d.x,
            metrics: ['value'],
            getValue: d => d.value,
            windowSize: 10,
        });
        expect(result.length).toBe(1);
        expect(result[0].metrics.value.mean).toBe(20); // (10+30)/2
        expect(result[0].metrics.value.count).toBe(2);
    });
    it('handles multiple metrics', () => {
        const data = [
            { x: 0, temp: 20, humid: 50 },
            { x: 1, temp: 22, humid: 55 },
            { x: 2, temp: 21, humid: 52 },
        ];
        const result = aggregate(data, {
            getX: d => d.x,
            metrics: ['temp', 'humid'],
            getValue: (d, m) => d[m],
            windowSize: 10,
        });
        expect(result.length).toBe(1);
        expect(result[0].metrics.temp.mean).toBe(21);
        expect(result[0].metrics.humid.mean).toBeCloseTo(52.333, 2);
    });
});
//# sourceMappingURL=aggregate.test.js.map