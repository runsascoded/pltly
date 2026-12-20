import { describe, expect, it } from 'vitest';
import { patternScene } from './pattern.js';
const ORIGIN = { x: 50, y: 20 };
const pattern = (p, { i = 0, color = '#00f', legend = false } = {}) => patternScene(p, i, color, ORIGIN, { legend });
const paint = (...args) => {
    const p = pattern(...args);
    return p && { bg: p.bg, color: p.color, opacity: p.opacity };
};
describe('patternScene', () => {
    it('is null for plain fills', () => {
        expect([pattern(undefined), pattern({}), pattern({ shape: '' }), pattern({ shape: ['/', ''] }, { i: 1 }), pattern({ shape: ['/'] }, { i: 1 })]).toEqual([null, null, null, null, null]);
    });
    it('draws one tile, starting at the origin', () => {
        expect(pattern({ shape: '-' })).toEqual({ width: 8, height: 8, x: 50, y: 20, scale: 1, bg: null, color: '#00f', opacity: 1, mark: { d: 'M0,4L8,4', strokeWidth: 2.4 } });
        expect(pattern({ shape: '.', size: 10, solidity: 1 }).mark).toEqual({ cx: 5, cy: 5, r: 10 / Math.sqrt(2) });
        expect(pattern({ shape: '/', size: 6 }).width).toBeCloseTo(6 * Math.SQRT2, 10);
    });
    it('colors: marks in the bar color, or over it', () => {
        expect([
            paint({ shape: '/' }),
            paint({ shape: '/', fillmode: 'overlay' }),
            paint({ shape: '/', fillmode: 'overlay' }, { color: '#ffd' }),
            paint({ shape: '/', fgcolor: ['#111', '#222'], bgcolor: ['#333', '#444'], fgopacity: 0.7 }, { i: 1 }),
            // per-bar colors win over `fgcolor` / `bgcolor`, as in plotly
            paint({ shape: '/', fgcolor: '#111', bgcolor: '#333' }, { i: 1, color: ['#a00', '#0a0'] }),
            paint({ shape: '/', fillmode: 'overlay', fgcolor: '#111' }, { i: 1, color: ['#a00', '#ff0'] }),
        ]).toEqual([
            { bg: null, color: '#00f', opacity: 1 },
            { bg: '#00f', color: '#fff', opacity: 0.5 },
            { bg: '#ffd', color: '#444', opacity: 0.5 },
            { bg: '#444', color: '#222', opacity: 0.7 },
            { bg: null, color: '#0a0', opacity: 1 },
            { bg: '#ff0', color: '#444', opacity: 0.5 },
        ]);
    });
    it('legend swatches: smaller, with capped or fixed sizes', () => {
        const size = (p) => {
            const { scale, width, mark } = pattern({ shape: '|', ...p }, { legend: true });
            return [scale, width, 'd' in mark && mark.strokeWidth];
        };
        expect([size({}), size({ size: 14, solidity: 0.5 }), size({ size: [3], solidity: [0.1] })]).toEqual([[0.8, 8, 2.4], [0.8, 10, 5], [0.8, 8, 4]]);
    });
});
