import { describe, expect, it } from 'vitest';
import { layoutScene } from '../svg/scene.js';
import { legendBelow, legendRows } from './legend-below.js';
const MODES = ['Subway', 'Rail', 'Bus', 'Ferry', 'Tramway', 'Auto', 'Bicycle'];
describe('legendRows', () => {
    it('fits one row when every item does, else equal columns of the widest', () => {
        expect([legendRows(MODES, 1000), legendRows(MODES, 330), legendRows(['New Jersey', 'Queens', 'Brooklyn', '60th Street'], 330), legendRows([], 330)]).toEqual([1, 3, 2, 0]);
    });
    it("gives the rows plotly's layout does, at any width", () => {
        // (`pltly/svg`'s legend, checked against plotly's in `svg-scene-parity.spec.ts`, with the same text widths)
        const charWidth = 5.7;
        const measure = (t) => t.length * charWidth;
        const actual = (names, plotWidth) => {
            const data = names.map((name) => ({ type: 'bar', name, x: [1], y: [1] }));
            const margin = { l: 40, r: 40, t: 10, b: 200 };
            const { legend } = legendBelow({ names, plotWidth, plotHeight: 300 });
            const size = { width: plotWidth + 80, height: 510 };
            const { legend: scene } = layoutScene(data, { margin, showlegend: true, legend: legend }, { ...size, measureText: (t, font) => ({ width: measure(t), height: font.size }) });
            return new Set(scene.items.map(i => i.y)).size;
        };
        const widths = Array.from({ length: 12 }, (_, i) => 200 + 70 * i);
        expect(widths.map(w => legendRows(MODES, w, { measure }))).toEqual(widths.map(w => actual(MODES, w)));
    });
});
describe('legendBelow', () => {
    it('keeps the legend a fixed distance below the plot area, and makes room for its rows', () => {
        const at = (plotHeight, plotWidth = 1000) => {
            const { legend, marginB } = legendBelow({ names: MODES, plotWidth, plotHeight });
            return [Math.round(-legend.y * plotHeight), marginB];
        };
        expect([at(200), at(500), at(500, 330)]).toEqual([[26, 67], [26, 67], [26, 105]]);
    });
});
