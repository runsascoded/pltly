import { describe, it, expect } from 'vitest';
import { lerp, narrowYearTicks, responsiveMargins } from './responsive';
describe('lerp', () => {
    it('interpolates linearly between bounds', () => {
        expect(lerp(500, 400, 800, 10, 50)).toBe(20);
    });
    it('clamps below minW', () => {
        expect(lerp(300, 400, 800, 10, 50)).toBe(10);
    });
    it('clamps above maxW', () => {
        expect(lerp(900, 400, 800, 10, 50)).toBe(50);
    });
    it('returns minV when minW === maxW', () => {
        expect(lerp(500, 500, 500, 10, 50)).toBe(10);
    });
    it('handles inverted value range (maxV < minV)', () => {
        expect(lerp(600, 400, 800, 50, 10)).toBe(30);
    });
});
describe('narrowYearTicks', () => {
    it('abbreviates years and sets -45° angle', () => {
        const result = narrowYearTicks([2022, 2023, 2024]);
        expect(result.ticktext).toEqual(["'22", "'23", "'24"]);
        expect(result.tickvals).toEqual(['2022-01-01', '2023-01-01', '2024-01-01']);
        expect(result.tickangle).toBe(-45);
        expect(result.tickmode).toBe('array');
    });
});
describe('responsiveMargins', () => {
    const defaults = { t: 40, r: 20, b: 50, l: 60 };
    const narrow = { l: 30, b: 35 };
    it('returns defaults when width >= threshold', () => {
        expect(responsiveMargins(800, defaults, narrow)).toEqual(defaults);
    });
    it('merges narrow overrides when width < threshold', () => {
        expect(responsiveMargins(400, defaults, narrow)).toEqual({
            t: 40, r: 20, b: 35, l: 30,
        });
    });
    it('returns defaults when narrow is undefined', () => {
        expect(responsiveMargins(400, defaults)).toEqual(defaults);
    });
    it('respects custom threshold', () => {
        expect(responsiveMargins(500, defaults, narrow, 400)).toEqual(defaults);
        expect(responsiveMargins(350, defaults, narrow, 400)).toEqual({
            t: 40, r: 20, b: 35, l: 30,
        });
    });
});
//# sourceMappingURL=responsive.test.js.map