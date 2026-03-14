import { describe, it, expect } from 'vitest';
import { TIME_WINDOWS, generateStepWindows, generateLogWindows, findOptimalWindow, getValidWindows, } from './windows';
describe('TIME_WINDOWS', () => {
    it('contains expected time windows', () => {
        expect(TIME_WINDOWS.length).toBe(14);
        expect(TIME_WINDOWS[0]).toEqual({ label: '1m', size: 60000 });
        expect(TIME_WINDOWS[2]).toEqual({ label: '3m', size: 180000 });
        expect(TIME_WINDOWS[9]).toEqual({ label: '4h', size: 14400000 });
        expect(TIME_WINDOWS[13]).toEqual({ label: '2d', size: 172800000 });
    });
});
describe('generateStepWindows', () => {
    it('generates 1, 2, 5 pattern', () => {
        const windows = generateStepWindows(100);
        const sizes = windows.map(w => w.size);
        expect(sizes).toEqual([1, 2, 5, 10, 20, 50, 100]);
    });
    it('stops at maxSteps', () => {
        const windows = generateStepWindows(25);
        const sizes = windows.map(w => w.size);
        expect(sizes).toEqual([1, 2, 5, 10, 20]);
    });
    it('generates labels matching sizes', () => {
        const windows = generateStepWindows(100);
        for (const w of windows) {
            expect(w.label).toBe(String(w.size));
        }
    });
});
describe('findOptimalWindow', () => {
    it('throws for empty windows', () => {
        expect(() => findOptimalWindow([], 1000, 100)).toThrow('No windows provided');
    });
    it('returns first window for zero/negative range', () => {
        const windows = generateStepWindows(100);
        expect(findOptimalWindow(windows, 0, 100)).toBe(windows[0]);
        expect(findOptimalWindow(windows, -10, 100)).toBe(windows[0]);
    });
    it('finds window closest to target points in log space', () => {
        const windows = generateStepWindows(1000);
        // Range=1000, target=100 points -> ideal window size = 10
        const result = findOptimalWindow(windows, 1000, 100);
        expect(result.size).toBe(10);
        // Range=1000, target=50 points -> ideal window size = 20
        const result2 = findOptimalWindow(windows, 1000, 50);
        expect(result2.size).toBe(20);
        // Range=1000, target=200 points -> ideal window size = 5
        const result3 = findOptimalWindow(windows, 1000, 200);
        expect(result3.size).toBe(5);
    });
    it('prefers log-space midpoint between options', () => {
        const windows = generateStepWindows(100);
        // Range=100, target=14.14 points -> ideal size = 7.07
        // Log-space midpoint between 5 and 10 is ~7.07, so could go either way
        // But our implementation picks the one with smaller log distance
        // log(14.14) = 2.65, log(20) = 3.0, log(10) = 2.3
        // Distance to 10: |2.65 - 2.3| = 0.35
        // Distance to 20: |2.65 - 3.0| = 0.35
        // Ties go to first encountered (10)
        const result = findOptimalWindow(windows, 100, 14.14);
        expect([5, 10]).toContain(result.size);
    });
});
describe('getValidWindows', () => {
    it('filters windows within point range', () => {
        const windows = generateStepWindows(1000);
        // Range=1000, target=100
        // minPoints = 10, maxPoints = 500
        // Window size 1 -> 1000 points (too many)
        // Window size 2 -> 500 points (at max, included)
        // Window size 5 -> 200 points (valid)
        // Window size 10 -> 100 points (valid)
        // Window size 20 -> 50 points (valid)
        // Window size 50 -> 20 points (valid)
        // Window size 100 -> 10 points (at min, included)
        // Window size 200 -> 5 points (too few)
        const valid = getValidWindows(windows, 1000, 100);
        const sizes = valid.map(w => w.size);
        expect(sizes).toEqual([2, 5, 10, 20, 50, 100]);
    });
    it('uses custom min/max points', () => {
        const windows = generateStepWindows(100);
        // Range=100, target=10, min=5, max=20
        const valid = getValidWindows(windows, 100, 10, 5, 20);
        const sizes = valid.map(w => w.size);
        // size=5 -> 20 points, size=10 -> 10 points, size=20 -> 5 points
        expect(sizes).toEqual([5, 10, 20]);
    });
    it('returns empty when no valid windows', () => {
        const windows = [{ label: 'huge', size: 1000000 }];
        const valid = getValidWindows(windows, 100, 100);
        expect(valid).toEqual([]);
    });
});
describe('generateLogWindows', () => {
    it('generates windows for a typical range', () => {
        const windows = generateLogWindows({ max: 1000, min: 1 });
        expect(windows.length).toBeGreaterThan(0);
        // All sizes should be positive log-space values
        for (const w of windows) {
            expect(w.size).toBeGreaterThan(0);
        }
    });
    it('window sizes are in log-space units', () => {
        const windows = generateLogWindows({ max: 1000000, min: 1 });
        // Each size should produce a reasonable number of windows over the range
        for (const w of windows) {
            const logRange = Math.log(1000000);
            const nWindows = Math.round(logRange / w.size);
            expect(nWindows).toBeGreaterThanOrEqual(2);
            expect(nWindows).toBeLessThanOrEqual(1000);
        }
    });
    it('returns empty for invalid ranges', () => {
        expect(generateLogWindows({ max: 0, min: 1 })).toEqual([]);
        expect(generateLogWindows({ max: 1, min: 1 })).toEqual([]);
        expect(generateLogWindows({ max: 100, min: -1 })).toEqual([]);
    });
    it('labels indicate data-space ratios', () => {
        const windows = generateLogWindows({ max: 1000, min: 1 });
        for (const w of windows) {
            expect(w.label).toMatch(/^\d+(\.\d+)?×$/);
        }
    });
});
//# sourceMappingURL=windows.test.js.map