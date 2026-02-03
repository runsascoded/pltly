import { describe, it, expect } from 'vitest';
import { rolling } from './rolling';
const getX = (d) => d.x;
const getValue = (d) => d.value;
describe('rolling', () => {
    it('returns empty array for empty input', () => {
        const result = rolling([], {
            getX,
            metrics: ['value'],
            getValue,
            windowSize: 10,
        });
        expect(result).toEqual([]);
    });
    it('applies centered rolling average', () => {
        const data = [
            { x: 0, value: 10 },
            { x: 1, value: 20 },
            { x: 2, value: 30 },
            { x: 3, value: 40 },
            { x: 4, value: 50 },
        ];
        const result = rolling(data, {
            getX,
            metrics: ['value'],
            getValue,
            windowSize: 2, // ±1 from center
        });
        expect(result.length).toBe(5);
        // At x=0, window is [-1, 1], includes x=0,1 -> mean = 15
        expect(result[0].smoothed.value.mean).toBe(15);
        expect(result[0].smoothed.value.count).toBe(2);
        // At x=1, window is [0, 2], includes x=0,1,2 -> mean = 20
        expect(result[1].smoothed.value.mean).toBe(20);
        expect(result[1].smoothed.value.count).toBe(3);
        // At x=2, window is [1, 3], includes x=1,2,3 -> mean = 30
        expect(result[2].smoothed.value.mean).toBe(30);
        expect(result[2].smoothed.value.count).toBe(3);
        // At x=3, window is [2, 4], includes x=2,3,4 -> mean = 40
        expect(result[3].smoothed.value.mean).toBe(40);
        expect(result[3].smoothed.value.count).toBe(3);
        // At x=4, window is [3, 5], includes x=3,4 -> mean = 45
        expect(result[4].smoothed.value.mean).toBe(45);
        expect(result[4].smoothed.value.count).toBe(2);
    });
    it('computes rolling stddev', () => {
        const data = [
            { x: 0, value: 10 },
            { x: 1, value: 20 },
            { x: 2, value: 30 },
        ];
        const result = rolling(data, {
            getX,
            metrics: ['value'],
            getValue,
            windowSize: 100, // Large window to include all points
        });
        // All points included, mean = 20, stddev = sqrt((100+0+100)/3) = sqrt(200/3) ≈ 8.165
        for (const pt of result) {
            expect(pt.smoothed.value.mean).toBe(20);
            expect(pt.smoothed.value.stddev).toBeCloseTo(8.165, 2);
            expect(pt.smoothed.value.count).toBe(3);
        }
    });
    it('preserves original data', () => {
        const data = [
            { x: 0, value: 10 },
            { x: 1, value: 20 },
        ];
        const result = rolling(data, {
            getX,
            metrics: ['value'],
            getValue,
            windowSize: 2,
        });
        expect(result[0].original).toBe(data[0]);
        expect(result[1].original).toBe(data[1]);
    });
    it('handles null values by excluding them', () => {
        const data = [
            { x: 0, value: 10 },
            { x: 1, value: null },
            { x: 2, value: 30 },
        ];
        const result = rolling(data, {
            getX: d => d.x,
            metrics: ['value'],
            getValue: d => d.value,
            windowSize: 100,
        });
        // Only 10 and 30 are valid, mean = 20
        expect(result[0].smoothed.value.mean).toBe(20);
        expect(result[0].smoothed.value.count).toBe(2);
    });
    it('handles multiple metrics', () => {
        const data = [
            { x: 0, temp: 20, humid: 50 },
            { x: 1, temp: 22, humid: 60 },
            { x: 2, temp: 24, humid: 70 },
        ];
        const result = rolling(data, {
            getX: d => d.x,
            metrics: ['temp', 'humid'],
            getValue: (d, m) => d[m],
            windowSize: 100,
        });
        expect(result[0].smoothed.temp.mean).toBe(22);
        expect(result[0].smoothed.humid.mean).toBe(60);
    });
});
//# sourceMappingURL=rolling.test.js.map