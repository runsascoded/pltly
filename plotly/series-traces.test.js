import { describe, expect, it } from 'vitest';
import { seriesFractions, seriesTraces } from './series-traces.js';
const X = [2022, 2023, 2024];
const SERIES = [
    { name: 'Rail', color: '#00f', values: [1000, 3000, null] },
    { name: 'Bus', color: '#f00', values: [3000, 1000, 2000] },
];
const PLOT = { plotWidth: 300, plotHeight: 200 };
const traces = (opts) => seriesTraces(X, SERIES, opts);
/** The label attributes of each trace. */
const labels = (opts) => traces(opts).traces.map(t => [t.text, t.textposition, t.textangle]);
describe('seriesFractions', () => {
    it("of each x's total, or each series' peak", () => {
        expect(seriesFractions(SERIES, 'total')).toEqual([[0.25, 0.75, null], [0.75, 0.25, 1]]);
        expect(seriesFractions(SERIES, 'peak')).toEqual([[1 / 3, 1, null], [1, 1 / 3, 2 / 3]]);
        expect(seriesFractions([{ ...SERIES[0], values: [0, 0] }], 'total')).toEqual([[0, 0]]);
        expect(seriesFractions([], 'total')).toEqual([]);
    });
});
describe('seriesTraces', () => {
    it('lines: counts, hover showing both', () => {
        expect(traces({ mode: 'lines', value: 'n', unit: ' riders' })).toEqual({
            traces: SERIES.map(({ name, color, values }, k) => ({
                type: 'scatter', mode: 'lines+markers', connectgaps: true, name, x: X, y: values,
                customdata: [[[1000, 0.25], [3000, 0.75], [null, null]], [[3000, 0.75], [1000, 0.25], [2000, 1]]][k],
                hovertemplate: `%{customdata[0]:,.0f} riders (%{customdata[1]:.1%})<extra>${name}</extra>`,
                line: { color, width: 2 }, marker: { color, size: 5 },
            })),
            barmode: 'stack',
            yaxis: { tickformat: '~s', rangemode: 'tozero' },
        });
    });
    it('bars: mode and value set `barmode`, `y` and the y axis', () => {
        const summary = (opts) => {
            const { traces: ts, barmode, yaxis } = traces(opts);
            return [ts.map(t => t.type), barmode, ts[0].y, yaxis.tickformat, yaxis.range];
        };
        expect([
            summary({ mode: 'stack', value: 'n' }),
            summary({ mode: 'stack', value: 'pct' }),
            summary({ mode: 'group', value: 'pct' }),
            summary({ mode: 'stack', value: 'pct', pctOf: 'peak' }),
        ]).toEqual([
            [['bar', 'bar'], 'stack', [1000, 3000, null], '~s', undefined],
            [['bar', 'bar'], 'stack', [0.25, 0.75, null], '.0%', [0, 1]],
            [['bar', 'bar'], 'group', [0.25, 0.75, null], '.0%', undefined],
            [['bar', 'bar'], 'stack', [1 / 3, 1, null], '.0%', undefined],
        ]);
    });
    it('labels inside: across stacked segments; along grouped bars too narrow for them', () => {
        expect(traces({ mode: 'stack', value: 'n', labels: 'in' }).uniformtext).toEqual({ mode: 'hide', minsize: 8 });
        expect(labels({ mode: 'stack', value: 'pct', labels: 'in' })).toEqual([[['25%', '75%', ''], 'inside', 0], [['75%', '25%', '100%'], 'inside', 0]]);
        // bars are 40px wide, then 13.3, then 13.1; "3k" is 13.2px
        expect([300, 100, 98].map(plotWidth => labels({ mode: 'group', value: 'n', labels: 'in', plotWidth })[0][2])).toEqual([0, 0, -90]);
    });
    it('labels above grouped bars, with room over the tallest', () => {
        const { traces: ts, yaxis } = traces({ mode: 'group', value: 'n', labels: 'out', ...PLOT });
        expect(labels({ mode: 'group', value: 'n', labels: 'out', ...PLOT })).toEqual([[['1k', '3k', ''], 'outside', 0], [['3k', '1k', '2k'], 'outside', 0]]);
        expect(ts.map(t => t.cliponaxis)).toEqual([false, false]);
        // 19px over a 3000-high bar, and 2%
        expect(yaxis.range).toEqual([0, 3000 * 200 / 181 * 1.02]);
        expect(traces({ mode: 'group', value: 'n', labels: 'out' }).traces.map(t => t.textposition)).toEqual(['none', 'none']);
    });
    it("stacks' totals, as annotations; `bargap` narrows the bars", () => {
        const totals = (opts) => traces({ mode: 'stack', value: 'n', labels: 'out', ...PLOT, ...opts }).annotations?.map(a => [a.x, a.y, a.text, a.textangle]);
        expect(totals({})).toEqual([[2022, 4000, '4k', 0], [2023, 4000, '4k', 0], [2024, 2000, '2k', 0]]);
        // "4k" is 13.2px: the bars are 13.3px wide, then 12.5 (too narrow even for one line, rotated)
        expect([totals({ plotWidth: 50 })?.[0][3], totals({ plotWidth: 50, bargap: 0.25 })]).toEqual([0, undefined]);
    });
});
