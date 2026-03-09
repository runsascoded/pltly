import { describe, it, expect } from 'vitest';
import { getSeriesLineProps } from './series-style';
describe('getSeriesLineProps', () => {
    describe('none strategy', () => {
        it('returns base color unchanged', () => {
            const props = getSeriesLineProps('#ff0000', 0, 3, { strategy: 'none' });
            expect(props).toEqual({ color: '#ff0000' });
        });
    });
    describe('dash strategy', () => {
        it('returns different dash patterns per series', () => {
            const p0 = getSeriesLineProps('#ff0000', 0, 3, { strategy: 'dash' });
            const p1 = getSeriesLineProps('#ff0000', 1, 3, { strategy: 'dash' });
            const p2 = getSeriesLineProps('#ff0000', 2, 3, { strategy: 'dash' });
            expect(p0.color).toBe('#ff0000');
            expect(p1.color).toBe('#ff0000');
            expect(p0.dash).toBe('solid');
            expect(p1.dash).toBe('dash');
            expect(p2.dash).toBe('dot');
        });
    });
    describe('hsl-nudge strategy', () => {
        it('returns different colors per series', () => {
            const p0 = getSeriesLineProps('#ff0000', 0, 3, { strategy: 'hsl-nudge' });
            const p1 = getSeriesLineProps('#ff0000', 1, 3, { strategy: 'hsl-nudge' });
            const p2 = getSeriesLineProps('#ff0000', 2, 3, { strategy: 'hsl-nudge' });
            expect(p0.color).not.toBe(p1.color);
            expect(p1.color).not.toBe(p2.color);
        });
        it('middle series is close to base color', () => {
            // For 3 series, idx 1 has offset 0 → should match base color
            const props = getSeriesLineProps('#ff0000', 1, 3, { strategy: 'hsl-nudge' });
            expect(props.color).toBe('#ff0000');
        });
        it('single series returns base color', () => {
            const props = getSeriesLineProps('#ff0000', 0, 1, { strategy: 'hsl-nudge' });
            expect(props.color).toBe('#ff0000');
        });
        it('respects custom hslConfig', () => {
            const p0 = getSeriesLineProps('#3498db', 0, 2, {
                strategy: 'hsl-nudge',
                hslConfig: { hueStep: 30, saturationStep: 0, lightnessStep: 0 },
            });
            const p1 = getSeriesLineProps('#3498db', 1, 2, {
                strategy: 'hsl-nudge',
                hslConfig: { hueStep: 30, saturationStep: 0, lightnessStep: 0 },
            });
            // Colors should differ only in hue
            expect(p0.color).not.toBe(p1.color);
        });
    });
});
//# sourceMappingURL=series-style.test.js.map