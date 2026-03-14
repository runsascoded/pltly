import { describe, it, expect } from 'vitest';
import { alignDualAxes } from './dual-axis';
/** Verify dtick is from the 1-2-2.5-5 × 10^k family */
function isNice(d) {
    const pow = Math.floor(Math.log10(d));
    const base = Math.pow(10, pow);
    const norm = d / base;
    return [1, 2, 2.5, 5, 10].some(s => Math.abs(norm - s) < 1e-10);
}
/** Verify tick count consistency: (hi - lo) / dtick === tickCount */
function verifyTickCount(result) {
    const n1 = Math.round((result.yaxis.range[1] - result.yaxis.range[0]) / result.yaxis.dtick);
    const n2 = Math.round((result.yaxis2.range[1] - result.yaxis2.range[0]) / result.yaxis2.dtick);
    expect(n1).toBe(result.tickCount);
    expect(n2).toBe(result.tickCount);
}
describe('alignDualAxes', () => {
    describe('real-world examples', () => {
        it('Hudson County: Deaths (0–40) vs Ratio (0–1.6)', () => {
            const result = alignDualAxes({ range1: [0, 40], range2: [0, 1.6] });
            expect(result).toEqual({
                yaxis: { range: [0, 40], dtick: 5 },
                yaxis2: { range: [0, 1.6], dtick: 0.2 },
                tickCount: 8,
            });
        });
        it('NJ statewide: Deaths (0–750) vs Ratio (0–2.5)', () => {
            const result = alignDualAxes({ range1: [0, 750], range2: [0, 2.5] });
            expect(result).toEqual({
                yaxis: { range: [0, 1000], dtick: 200 },
                yaxis2: { range: [0, 2.5], dtick: 0.5 },
                tickCount: 5,
            });
        });
        it('negative-to-positive: -10 to 40 vs 0 to 2', () => {
            const result = alignDualAxes({ range1: [-10, 40], range2: [0, 2] });
            expect(result).toEqual({
                yaxis: { range: [-10, 40], dtick: 10 },
                yaxis2: { range: [0, 2.5], dtick: 0.5 },
                tickCount: 5,
            });
        });
    });
    describe('alignment invariants', () => {
        const cases = [
            { label: '0–40 vs 0–1.6', r1: [0, 40], r2: [0, 1.6] },
            { label: '0–700 vs 0–2.5', r1: [0, 700], r2: [0, 2.5] },
            { label: '-10–40 vs 0–2', r1: [-10, 40], r2: [0, 2] },
            { label: '0–37 vs 0–1.3', r1: [0, 37], r2: [0, 1.3] },
            { label: '0–100 vs 0–3', r1: [0, 100], r2: [0, 3] },
            { label: '0–0.05 vs 0–0.003', r1: [0, 0.05], r2: [0, 0.003] },
            { label: '10–90 vs 1–8', r1: [10, 90], r2: [1, 8] },
            { label: '0–1200 vs 0–4.5', r1: [0, 1200], r2: [0, 4.5] },
            { label: '0–15 vs 0–600', r1: [0, 15], r2: [0, 600] },
            { label: '-50–50 vs -2–3', r1: [-50, 50], r2: [-2, 3] },
        ];
        for (const { label, r1, r2 } of cases) {
            it(`${label}: tick counts match`, () => {
                const result = alignDualAxes({ range1: r1, range2: r2 });
                expect(result).not.toBeNull();
                verifyTickCount(result);
            });
            it(`${label}: dticks are nice numbers`, () => {
                const result = alignDualAxes({ range1: r1, range2: r2 });
                expect(result).not.toBeNull();
                expect(isNice(result.yaxis.dtick)).toBe(true);
                expect(isNice(result.yaxis2.dtick)).toBe(true);
            });
            it(`${label}: ranges cover data`, () => {
                const result = alignDualAxes({ range1: r1, range2: r2 });
                expect(result).not.toBeNull();
                expect(result.yaxis.range[0]).toBeLessThanOrEqual(r1[0]);
                expect(result.yaxis.range[1]).toBeGreaterThanOrEqual(r1[1]);
                expect(result.yaxis2.range[0]).toBeLessThanOrEqual(r2[0]);
                expect(result.yaxis2.range[1]).toBeGreaterThanOrEqual(r2[1]);
            });
        }
    });
    describe('tick count bounds', () => {
        it('default range 4–8', () => {
            const result = alignDualAxes({ range1: [0, 100], range2: [0, 3] });
            expect(result).not.toBeNull();
            expect(result.tickCount).toBeGreaterThanOrEqual(4);
            expect(result.tickCount).toBeLessThanOrEqual(8);
        });
        it('custom range 5–10', () => {
            const result = alignDualAxes({
                range1: [0, 100],
                range2: [0, 3],
                minTicks: 5,
                maxTicks: 10,
            });
            expect(result).not.toBeNull();
            expect(result.tickCount).toBeGreaterThanOrEqual(5);
            expect(result.tickCount).toBeLessThanOrEqual(10);
        });
        it('narrow range minTicks=maxTicks=6', () => {
            const result = alignDualAxes({
                range1: [0, 60],
                range2: [0, 3],
                minTicks: 6,
                maxTicks: 6,
            });
            expect(result).not.toBeNull();
            expect(result.tickCount).toBe(6);
            verifyTickCount(result);
        });
    });
    describe('includeZero', () => {
        it('default (true): axes include 0 even if data starts above', () => {
            const result = alignDualAxes({ range1: [5, 40], range2: [0.3, 1.6] });
            expect(result).not.toBeNull();
            expect(result.yaxis.range[0]).toBe(0);
            expect(result.yaxis2.range[0]).toBe(0);
        });
        it('false: ranges start near data min', () => {
            const result = alignDualAxes({
                range1: [50, 90],
                range2: [3, 7],
                includeZero: false,
            });
            expect(result).not.toBeNull();
            expect(result.yaxis.range[0]).toBeGreaterThan(0);
            expect(result.yaxis2.range[0]).toBeGreaterThan(0);
            expect(result.yaxis.range[0]).toBeLessThanOrEqual(50);
            expect(result.yaxis2.range[0]).toBeLessThanOrEqual(3);
        });
    });
    describe('minimizes wasted space', () => {
        it('zero waste when data fits perfectly (0–40, dtick=5)', () => {
            const result = alignDualAxes({ range1: [0, 40], range2: [0, 1.6] });
            expect(result).not.toBeNull();
            expect(result.yaxis.range).toEqual([0, 40]);
            expect(result.yaxis2.range).toEqual([0, 1.6]);
        });
        it('prefers less total waste over fewer ticks', () => {
            // N=5 with dtick=200 → 0–1000 (33% waste on left, 0% right, total 33%)
            // N=8 with dtick=100 → 0–800 (7% waste left, 60% right, total 67%)
            // Should pick N=5
            const result = alignDualAxes({ range1: [0, 750], range2: [0, 2.5] });
            expect(result).not.toBeNull();
            expect(result.tickCount).toBe(5);
        });
    });
    describe('edge cases / error handling', () => {
        it('returns null for zero-span range (left)', () => {
            expect(alignDualAxes({ range1: [5, 5], range2: [0, 10] })).toBeNull();
        });
        it('returns null for zero-span range (right)', () => {
            expect(alignDualAxes({ range1: [0, 10], range2: [3, 3] })).toBeNull();
        });
        it('returns null for Infinity', () => {
            expect(alignDualAxes({ range1: [0, Infinity], range2: [0, 10] })).toBeNull();
        });
        it('returns null for NaN', () => {
            expect(alignDualAxes({ range1: [NaN, 10], range2: [0, 10] })).toBeNull();
        });
        it('returns null for negative span (min > max)', () => {
            expect(alignDualAxes({ range1: [40, 0], range2: [0, 10] })).toBeNull();
        });
        it('handles very small ranges without error', () => {
            const result = alignDualAxes({ range1: [0, 0.0001], range2: [0, 0.00005] });
            expect(result).not.toBeNull();
            verifyTickCount(result);
            expect(result.yaxis.dtick).toBeGreaterThan(0);
            expect(result.yaxis2.dtick).toBeGreaterThan(0);
        });
        it('handles very large ranges without error', () => {
            const result = alignDualAxes({ range1: [0, 1e9], range2: [0, 5e6] });
            expect(result).not.toBeNull();
            verifyTickCount(result);
        });
    });
    describe('symmetry', () => {
        it('swapping axes swaps results', () => {
            const r1 = alignDualAxes({ range1: [0, 40], range2: [0, 1.6] });
            const r2 = alignDualAxes({ range1: [0, 1.6], range2: [0, 40] });
            expect(r1).not.toBeNull();
            expect(r2).not.toBeNull();
            expect(r1.yaxis).toEqual(r2.yaxis2);
            expect(r1.yaxis2).toEqual(r2.yaxis);
            expect(r1.tickCount).toBe(r2.tickCount);
        });
    });
    describe('TickDensity API', () => {
        it('nticks density matches deprecated minTicks/maxTicks', () => {
            const oldApi = alignDualAxes({
                range1: [0, 100],
                range2: [0, 3],
                minTicks: 5,
                maxTicks: 10,
            });
            const newApi = alignDualAxes({
                range1: [0, 100],
                range2: [0, 3],
                density: { nticks: { min: 5, max: 10 } },
            });
            expect(oldApi).toEqual(newApi);
        });
        it('pxPerTick density computes tick range from height', () => {
            // height=400, pxPerTick 50–100 → minN=4, maxN=8
            const result = alignDualAxes({
                range1: [0, 100],
                range2: [0, 3],
                density: { pxPerTick: { min: 50, max: 100 } },
                height: 400,
            });
            const defaultResult = alignDualAxes({
                range1: [0, 100],
                range2: [0, 3],
            });
            // Same as default 4–8 range
            expect(result).toEqual(defaultResult);
        });
        it('pxPerTick without height falls back to default', () => {
            const result = alignDualAxes({
                range1: [0, 100],
                range2: [0, 3],
                density: { pxPerTick: { min: 50, max: 100 } },
            });
            const defaultResult = alignDualAxes({
                range1: [0, 100],
                range2: [0, 3],
            });
            expect(result).toEqual(defaultResult);
        });
        it('pxPerTick with large height produces more ticks', () => {
            // height=800, pxPerTick 50–100 → minN=8, maxN=16
            const result = alignDualAxes({
                range1: [0, 100],
                range2: [0, 3],
                density: { pxPerTick: { min: 50, max: 100 } },
                height: 800,
            });
            expect(result).not.toBeNull();
            expect(result.tickCount).toBeGreaterThanOrEqual(8);
            expect(result.tickCount).toBeLessThanOrEqual(16);
            verifyTickCount(result);
        });
    });
});
//# sourceMappingURL=dual-axis.test.js.map