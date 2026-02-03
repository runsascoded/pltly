import { describe, it, expect } from 'vitest';
import { aggregateDate, aggregateLinear, rollingDate, rollingLinear, getDefaultWindows, } from './modes';
import { TIME_WINDOWS } from './windows';
describe('aggregateDate', () => {
    it('returns Date objects for timestamps', () => {
        const data = [
            { timestamp: new Date('2024-01-01T00:00:00Z'), value: 10 },
            { timestamp: new Date('2024-01-01T00:01:00Z'), value: 20 },
            { timestamp: new Date('2024-01-01T00:02:00Z'), value: 30 },
        ];
        const result = aggregateDate(data, {
            getTime: d => d.timestamp,
            metrics: ['value'],
            getValue: d => d.value,
            window: { label: '5m', size: 5 * 60 * 1000 },
        });
        expect(result.length).toBe(1);
        expect(result[0].time).toBeInstanceOf(Date);
        expect(result[0].timeEnd).toBeInstanceOf(Date);
        expect(result[0].metrics.value.mean).toBe(20);
    });
    it('accepts ms timestamps as input', () => {
        const baseTime = new Date('2024-01-01T00:00:00Z').getTime();
        const data = [
            { timestamp: baseTime, value: 10 },
            { timestamp: baseTime + 60000, value: 20 },
        ];
        const result = aggregateDate(data, {
            getTime: d => d.timestamp,
            metrics: ['value'],
            getValue: d => d.value,
            window: TIME_WINDOWS[0], // 1m
        });
        expect(result.length).toBe(2);
        expect(result[0].time.getTime()).toBe(baseTime);
    });
});
describe('aggregateLinear', () => {
    it('returns numeric x values', () => {
        const data = [
            { step: 0, error: 1.0 },
            { step: 1, error: 0.5 },
            { step: 2, error: 0.3 },
        ];
        const result = aggregateLinear(data, {
            getX: d => d.step,
            metrics: ['error'],
            getValue: d => d.error,
            windowSize: 10,
        });
        expect(result.length).toBe(1);
        expect(typeof result[0].x).toBe('number');
        expect(result[0].x).toBe(0);
        expect(result[0].xEnd).toBe(10);
    });
});
describe('rollingDate', () => {
    it('applies rolling average with Date input', () => {
        const data = [
            { timestamp: new Date('2024-01-01T00:00:00Z'), value: 10 },
            { timestamp: new Date('2024-01-01T00:01:00Z'), value: 20 },
            { timestamp: new Date('2024-01-01T00:02:00Z'), value: 30 },
        ];
        const result = rollingDate(data, {
            getTime: d => d.timestamp,
            metrics: ['value'],
            getValue: d => d.value,
            window: { label: '2m', size: 2 * 60 * 1000 },
        });
        expect(result.length).toBe(3);
        expect(result[0].original).toBe(data[0]);
        expect(result[1].smoothed.value.mean).toBe(20); // All 3 points in window
    });
});
describe('rollingLinear', () => {
    it('applies rolling average with numeric input', () => {
        const data = [
            { step: 0, error: 10 },
            { step: 1, error: 20 },
            { step: 2, error: 30 },
        ];
        const result = rollingLinear(data, {
            getX: d => d.step,
            metrics: ['error'],
            getValue: d => d.error,
            windowSize: 100,
        });
        expect(result.length).toBe(3);
        expect(result[0].smoothed.error.mean).toBe(20);
    });
});
describe('getDefaultWindows', () => {
    it('returns TIME_WINDOWS for date mode', () => {
        const windows = getDefaultWindows('date');
        expect(windows).toBe(TIME_WINDOWS);
    });
    it('generates step windows for linear mode', () => {
        const windows = getDefaultWindows('linear', 100);
        const sizes = windows.map(w => w.size);
        expect(sizes).toEqual([1, 2, 5, 10, 20, 50, 100]);
    });
    it('uses default maxSteps for linear mode', () => {
        const windows = getDefaultWindows('linear', 10000);
        expect(windows.length).toBeGreaterThan(10);
        expect(windows[windows.length - 1].size).toBe(10000);
    });
});
//# sourceMappingURL=modes.test.js.map