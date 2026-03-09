import { describe, it, expect } from 'vitest';
import { fadeColor, lightenColor } from './fade';
describe('fadeColor', () => {
    it('desaturates a vivid red', () => {
        const faded = fadeColor('#ff0000');
        // Hue preserved (red ≈ 0°), saturation → 30%, lightness → 50%
        expect(faded).toBe('#a65959');
    });
    it('desaturates a vivid blue', () => {
        const faded = fadeColor('#0000ff');
        // Hue preserved (blue ≈ 240°), saturation → 30%, lightness → 50%
        expect(faded).toBe('#5959a6');
    });
    it('desaturates a vivid green', () => {
        const faded = fadeColor('#00ff00');
        // Hue preserved (green ≈ 120°), saturation → 30%, lightness → 50%
        expect(faded).toBe('#59a659');
    });
    it('handles grey (no saturation)', () => {
        const faded = fadeColor('#808080');
        // Grey has 0 saturation, hue is 0; output is hsl(0, 30%, 50%)
        expect(faded).toBe('#a65959');
    });
    it('returns consistent results for same input', () => {
        expect(fadeColor('#3498db')).toBe(fadeColor('#3498db'));
    });
    describe('opacity mode', () => {
        it('returns rgba for red with opacity', () => {
            expect(fadeColor('#ff0000', { opacity: 0.35 })).toBe('rgba(255, 0, 0, 0.35)');
        });
        it('returns rgba for blue with opacity', () => {
            expect(fadeColor('#0000ff', { opacity: 0.7 })).toBe('rgba(0, 0, 255, 0.7)');
        });
        it('returns rgba for arbitrary hex with opacity 1', () => {
            expect(fadeColor('#3498db', { opacity: 1 })).toBe('rgba(52, 152, 219, 1)');
        });
        it('returns rgba with opacity 0', () => {
            expect(fadeColor('#ffffff', { opacity: 0 })).toBe('rgba(255, 255, 255, 0)');
        });
        it('still uses HSL desaturation when no opacity given', () => {
            expect(fadeColor('#ff0000')).toBe('#a65959');
            expect(fadeColor('#ff0000', {})).toBe('#a65959');
        });
    });
});
describe('lightenColor', () => {
    it('lightens black toward white at default factor', () => {
        expect(lightenColor('#000000')).toBe('#666666');
    });
    it('white stays white', () => {
        expect(lightenColor('#ffffff')).toBe('#ffffff');
    });
    it('factor 0 returns original', () => {
        expect(lightenColor('#b84090', 0)).toBe('#b84090');
    });
    it('factor 1 returns white', () => {
        expect(lightenColor('#b84090', 1)).toBe('#ffffff');
    });
    it('lightens a color partially', () => {
        // #b84090 with factor 0.6: each channel blended 60% toward 255
        const result = lightenColor('#b84090', 0.6);
        // r: 184 + (255-184)*0.6 = 184 + 42.6 = 227
        // g: 64 + (255-64)*0.6 = 64 + 114.6 = 179
        // b: 144 + (255-144)*0.6 = 144 + 66.6 = 211
        expect(result).toBe('#e3b3d3');
    });
});
//# sourceMappingURL=fade.test.js.map