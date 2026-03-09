import { describe, it, expect } from 'vitest';
import { generateDateTicks } from './date-ticks';
describe('generateDateTicks', () => {
    it('generates ticks for a 24-hour range', () => {
        const start = new Date('2024-03-09T00:00:00Z');
        const end = new Date('2024-03-10T00:00:00Z');
        const { tickvals, ticktext } = generateDateTicks({
            range: [start, end],
            containerWidth: 800,
        });
        expect(tickvals.length).toBeGreaterThan(0);
        expect(tickvals.length).toBe(ticktext.length);
        // All tickvals should be valid ISO strings
        for (const tv of tickvals) {
            expect(new Date(tv).toISOString()).toBe(tv);
        }
    });
    it('shows date on first tick with multiLine', () => {
        const start = new Date('2024-03-09T06:00:00Z');
        const end = new Date('2024-03-09T18:00:00Z');
        const { ticktext } = generateDateTicks({
            range: [start, end],
            containerWidth: 800,
            multiLine: true,
        });
        // First tick should include a date
        expect(ticktext[0]).toMatch(/<br>/);
    });
    it('omits date on same-day ticks with multiLine', () => {
        const start = new Date('2024-03-09T06:00:00Z');
        const end = new Date('2024-03-09T18:00:00Z');
        const { ticktext } = generateDateTicks({
            range: [start, end],
            containerWidth: 800,
            multiLine: true,
        });
        // At least one non-first tick should NOT include a date
        const nonFirstTicks = ticktext.slice(1);
        const withoutDate = nonFirstTicks.filter(t => !t.includes('<br>'));
        expect(withoutDate.length).toBeGreaterThan(0);
    });
    it('skips multiLine when disabled', () => {
        const start = new Date('2024-03-09T06:00:00Z');
        const end = new Date('2024-03-10T06:00:00Z');
        const { ticktext } = generateDateTicks({
            range: [start, end],
            containerWidth: 800,
            multiLine: false,
        });
        // No <br> in any tick
        for (const t of ticktext) {
            expect(t).not.toContain('<br>');
        }
    });
    it('produces fewer ticks for narrow containers', () => {
        const start = new Date('2024-03-09T00:00:00Z');
        const end = new Date('2024-03-10T00:00:00Z');
        const wide = generateDateTicks({ range: [start, end], containerWidth: 1200 });
        const narrow = generateDateTicks({ range: [start, end], containerWidth: 300 });
        expect(wide.tickvals.length).toBeGreaterThan(narrow.tickvals.length);
    });
    it('accepts timestamps (ms) as range', () => {
        const start = Date.UTC(2024, 2, 9, 0, 0, 0);
        const end = Date.UTC(2024, 2, 10, 0, 0, 0);
        const { tickvals } = generateDateTicks({
            range: [start, end],
            containerWidth: 800,
        });
        expect(tickvals.length).toBeGreaterThan(0);
    });
    it('shows date change across midnight boundary', () => {
        const start = new Date('2024-03-09T20:00:00Z');
        const end = new Date('2024-03-10T08:00:00Z');
        const { ticktext } = generateDateTicks({
            range: [start, end],
            containerWidth: 800,
            multiLine: true,
        });
        // Should have at least one tick with a new date
        const dateChangeTicks = ticktext.filter(t => t.includes('3/10'));
        expect(dateChangeTicks.length).toBeGreaterThan(0);
        // The first tick showing 3/10 should include <br>
        expect(dateChangeTicks[0]).toMatch(/<br>/);
    });
});
//# sourceMappingURL=date-ticks.test.js.map