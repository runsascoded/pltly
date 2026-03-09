import { describe, it, expect } from 'vitest';
import { fadeColor } from './fade';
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
});
//# sourceMappingURL=fade.test.js.map