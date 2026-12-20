import { describe, it, expect } from 'vitest';
import { applyStyle, fadeTargets, flattenStyle, soloEmptiedYAxes, soloVisibility, traceActivity } from './fade.js';
const line = (name, color, extra = {}) => ({ name, line: { color }, ...extra });
const FADED = { opacity: 0.3 };
describe('traceActivity / fadeTargets: legendgroup shadow traces', () => {
    // demo `shadow-fade`: group B = one visible member + two same-color shadows
    const shadowFade = [
        line('B-old1', '#ff7f0e', { legendgroup: 'B', showlegend: false }),
        line('B-old2', '#ff7f0e', { legendgroup: 'B', showlegend: false }),
        line('B', '#ff7f0e', { legendgroup: 'B', showlegend: true }),
        line('C', '#2ca02c', { legendgroup: 'C', showlegend: true }),
    ];
    it('shadows follow their single visible sibling', () => {
        expect(traceActivity(shadowFade, 'C')).toEqual(['inactive', 'inactive', 'inactive', 'active']);
        expect(traceActivity(shadowFade, 'B')).toEqual(['active', 'active', 'active', 'inactive']);
        expect(fadeTargets(shadowFade, 'C')).toEqual([FADED, FADED, FADED, undefined]);
    });
    // demo `shadow-recolor`: the shadow's color differs from its only visible sibling
    const shadowRecolor = [
        line('P', '#1f77b4', { legendgroup: 'P', showlegend: true }),
        line('P-future', '#9ecae1', { legendgroup: 'P', showlegend: false }),
        line('Q', '#2ca02c', { legendgroup: 'Q', showlegend: true }),
    ];
    it('ignores color when the group has one visible member', () => {
        expect(fadeTargets(shadowRecolor, 'Q')).toEqual([FADED, FADED, undefined]);
        expect(fadeTargets(shadowRecolor, 'P')).toEqual([undefined, undefined, FADED]);
    });
    // demo `shadow-multi`: one group, two visible members, shadows routed by color
    const shadowMulti = [
        line('TL', '#d62728', { legendgroup: 'losses', showlegend: true }),
        line('VL', '#ff7f0e', { legendgroup: 'losses', showlegend: true }),
        line('TL-old', '#d62728', { legendgroup: 'losses', showlegend: false }),
        line('VL-old', '#ff7f0e', { legendgroup: 'losses', showlegend: false }),
    ];
    it('routes shadows by color in a multi-visible-member group', () => {
        expect(fadeTargets(shadowMulti, 'TL')).toEqual([undefined, FADED, undefined, FADED]);
        expect(fadeTargets(shadowMulti, 'VL')).toEqual([FADED, undefined, FADED, undefined]);
    });
    it('falls back to "any member active" for an unmatched shadow color, and to name equality without a group', () => {
        const traces = [
            ...shadowMulti,
            line('odd', '#000000', { legendgroup: 'losses', showlegend: false }),
            line('TL', '#123456', { showlegend: false }),
            line('lonely', '#123456', { showlegend: false }),
        ];
        expect(traceActivity(traces, 'TL').slice(4)).toEqual(['active', 'active', 'inactive']);
    });
});
describe('fadeTargets: options and exemptions', () => {
    const traces = [line('A', '#111'), line('B', '#222'), line('band', '#333', { showlegend: false, hoverinfo: 'skip' }), line('C', '#444', { showlegend: false, hoverinfo: 'none' })];
    it('styles nothing when no trace is active', () => {
        expect(fadeTargets(traces, null)).toEqual([null, null, null, null]);
    });
    it("exempts `showlegend:false` + `hoverinfo:'skip'` traces, but not `hoverinfo:'none'`", () => {
        expect(traceActivity(traces, 'A')).toEqual(['active', 'inactive', 'exempt', 'inactive']);
        expect(traceActivity(traces, null)).toEqual([null, null, 'exempt', null]);
    });
    it('applies activeStyle / inactiveStyle / fadeOpacity', () => {
        expect(fadeTargets(traces, 'A', { fadeOpacity: 0.5 })).toEqual([undefined, { opacity: 0.5 }, null, { opacity: 0.5 }]);
        expect(fadeTargets(traces, 'B', {
            activeStyle: (_t, i) => ({ line: { width: 5 }, i }),
            inactiveStyle: t => t.name === 'C' ? null : { line: { color: '#bbb' } },
        })).toEqual([{ line: { color: '#bbb' } }, { line: { width: 5 }, i: 1 }, null, null]);
    });
    it("styles nothing in 'hide' mode", () => {
        expect(fadeTargets(traces, 'A', { soloMode: 'hide' })).toEqual([null, null, null, null]);
    });
});
describe('soloVisibility / flattenStyle / applyStyle', () => {
    it("hides every legend-visible trace except the active one ('hide' mode)", () => {
        const traces = [line('A', '#1'), line('B', '#2'), line('s', '#3', { showlegend: false })];
        expect(soloVisibility(traces, null)).toBe(traces);
        expect(soloVisibility(traces, 'B').map(t => t.visible)).toEqual(['legendonly', true, undefined]);
    });
    it('names the y axes that solo empties', () => {
        const traces = [line('A', '#1'), line('B', '#2', { yaxis: 'y2' }), line('C', '#3', { yaxis: 'y3', visible: 'legendonly' })];
        expect(['A', 'B', 'C', null].map(active => soloEmptiedYAxes(traces, active))).toEqual([['y2'], ['y'], ['y', 'y2'], []]);
        // a trace without a legend entry stays
        expect(soloEmptiedYAxes([...traces, line('s', '#4', { showlegend: false })], 'B')).toEqual([]);
    });
    it('flattens nested styles to dot-paths, keeping arrays as leaves', () => {
        expect(flattenStyle({ opacity: 0.3, line: { width: 5, dash: 'dot' }, marker: { color: ['a', 'b'] } }))
            .toEqual({ opacity: 0.3, 'line.width': 5, 'line.dash': 'dot', 'marker.color': ['a', 'b'] });
    });
    it('deep-merges a style into a trace without mutating it', () => {
        const t = { name: 'A', line: { color: '#111', width: 2 }, opacity: 0.8 };
        expect(applyStyle(t, { line: { width: 5 }, marker: { size: 3 }, opacity: null })).toEqual({ name: 'A', line: { color: '#111', width: 5 }, marker: { size: 3 } });
        expect(t).toEqual({ name: 'A', line: { color: '#111', width: 2 }, opacity: 0.8 });
        expect(applyStyle(t, null)).toBe(t);
    });
    it('takes dot-path keys, like `Plotly.restyle`', () => {
        const t = { name: 'A', line: { color: '#111', width: 2 }, opacity: 0.8 };
        expect(applyStyle(t, { 'line.width': 5, 'marker.line.width': 1, 'line.dash': 'dot' }))
            .toEqual({ name: 'A', line: { color: '#111', width: 5, dash: 'dot' }, marker: { line: { width: 1 } }, opacity: 0.8 });
        expect(applyStyle(t, { 'line.width': null })).toEqual({ name: 'A', line: { color: '#111' }, opacity: 0.8 });
        expect(t).toEqual({ name: 'A', line: { color: '#111', width: 2 }, opacity: 0.8 });
    });
});
