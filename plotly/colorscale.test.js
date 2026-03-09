import { describe, it, expect } from 'vitest';
import { getColorAt, getColors, lerpColor, INFERNO, VIRIDIS } from './colorscale';
describe('lerpColor', () => {
    it('returns first color at t=0', () => {
        expect(lerpColor('#000000', '#ffffff', 0)).toBe('#000000');
    });
    it('returns second color at t=1', () => {
        expect(lerpColor('#000000', '#ffffff', 1)).toBe('#ffffff');
    });
    it('returns midpoint at t=0.5', () => {
        expect(lerpColor('#000000', '#ffffff', 0.5)).toBe('#808080');
    });
});
describe('getColorAt', () => {
    it('returns first stop color at t=0', () => {
        expect(getColorAt(INFERNO, 0)).toBe('#420a68');
    });
    it('returns last stop color at t=1', () => {
        expect(getColorAt(INFERNO, 1)).toBe('#fcffa4');
    });
    it('interpolates at midpoint', () => {
        const mid = getColorAt(INFERNO, 0.5);
        expect(mid).toBe('#dd513a');
    });
    it('clamps below 0', () => {
        expect(getColorAt(INFERNO, -1)).toBe('#420a68');
    });
    it('clamps above 1', () => {
        expect(getColorAt(INFERNO, 2)).toBe('#fcffa4');
    });
});
describe('getColors', () => {
    it('returns empty for n=0', () => {
        expect(getColors(VIRIDIS, 0)).toEqual([]);
    });
    it('returns midpoint for n=1', () => {
        const colors = getColors(VIRIDIS, 1);
        expect(colors).toHaveLength(1);
        expect(colors[0]).toBe(getColorAt(VIRIDIS, 0.5));
    });
    it('returns n evenly-spaced colors', () => {
        const colors = getColors(VIRIDIS, 5);
        expect(colors).toHaveLength(5);
        expect(colors[0]).toBe(getColorAt(VIRIDIS, 0));
        expect(colors[4]).toBe(getColorAt(VIRIDIS, 1));
    });
    it('all colors are valid hex', () => {
        const colors = getColors(INFERNO, 10);
        for (const c of colors) {
            expect(c).toMatch(/^#[0-9a-f]{6}$/);
        }
    });
});
//# sourceMappingURL=colorscale.test.js.map