import { describe, it, expect } from 'vitest';
import { DARK_THEME, LIGHT_THEME, themedLayout } from './theme.js';
describe('PlotTheme', () => {
    it('DARK_THEME has dark background', () => {
        expect(DARK_THEME.bg).toBe('#1a1a2e');
        expect(DARK_THEME.font).toBe('#e4e4e4');
    });
    it('LIGHT_THEME has light background', () => {
        expect(LIGHT_THEME.bg).toBe('#ffffff');
        expect(LIGHT_THEME.font).toBe('#212529');
    });
});
describe('themedLayout', () => {
    it('uses transparent backgrounds by default', () => {
        const layout = themedLayout(DARK_THEME);
        expect(layout.paper_bgcolor).toBe('transparent');
        expect(layout.plot_bgcolor).toBe('transparent');
        expect(layout.font).toEqual({ color: '#e4e4e4' });
        expect(layout.xaxis).toEqual({ gridcolor: '#3a3a5a', linecolor: '#3a3a5a', zerolinecolor: '#3a3a5a' });
        expect(layout.yaxis).toEqual({ gridcolor: '#3a3a5a', linecolor: '#3a3a5a', zerolinecolor: '#3a3a5a' });
    });
    it('applies font color from theme', () => {
        const layout = themedLayout(LIGHT_THEME);
        expect(layout.paper_bgcolor).toBe('transparent');
        expect(layout.font).toEqual({ color: '#212529' });
    });
});
