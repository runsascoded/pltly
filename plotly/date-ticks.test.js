import { describe, it, expect } from 'vitest';
import { generateDateTicks } from './date-ticks.js';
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
        // All tickvals should be local-format `YYYY-MM-DD HH:MM:SS` strings
        for (const tv of tickvals) {
            expect(tv).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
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
    it('emits tickvals whose local wall-clock matches the label hour (non-UTC TZ)', () => {
        // Plotly is TZ-agnostic: it parses date strings as if-UTC. Callers that
        // format their `xaxis.range` in local-time `YYYY-MM-DD HH:MM:SS` form
        // need our tickvals in the same encoding so positions line up.
        const origTz = process.env.TZ;
        process.env.TZ = 'America/New_York';
        try {
            // Real-UTC range: 06:00 → 18:00 UTC = 02:00 → 14:00 EDT (DST in March 2024)
            const start = new Date('2024-03-09T06:00:00Z');
            const end = new Date('2024-03-09T18:00:00Z');
            const { tickvals, ticktext } = generateDateTicks({
                range: [start, end],
                containerWidth: 800,
            });
            expect(tickvals.length).toBeGreaterThan(0);
            // Pre-DST switch (2024-03-10 02:00 EST → EDT), so this is EST: UTC-5.
            // 06:00 UTC = 01:00 EST, 18:00 UTC = 13:00 EST.
            // Hour-aligned tickvals should be 01..13 EST.
            for (let i = 0; i < tickvals.length; i++) {
                const m = tickvals[i].match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/);
                expect(m).not.toBeNull();
                const tickHour = +m[4];
                expect(tickHour).toBeGreaterThanOrEqual(1);
                expect(tickHour).toBeLessThanOrEqual(13);
                // Label's hour should match the tickval's wall-clock hour.
                // Strip optional `<br>M/D` suffix from multiLine labels.
                const label = ticktext[i].split('<br>')[0];
                const labelMatch = label.match(/^(\d{1,2})(?::(\d{2}))?(am|pm)$/);
                expect(labelMatch).not.toBeNull();
                let labelHour = +labelMatch[1];
                if (labelMatch[3] === 'am' && labelHour === 12)
                    labelHour = 0;
                if (labelMatch[3] === 'pm' && labelHour !== 12)
                    labelHour += 12;
                expect(labelHour).toBe(tickHour);
            }
        }
        finally {
            if (origTz === undefined)
                delete process.env.TZ;
            else
                process.env.TZ = origTz;
        }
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
