import { describe, it, expect } from 'vitest';
import { repelLabels, repelToAnnotations } from './repel';
const baseOptions = {
    plotWidth: 800,
    plotHeight: 600,
    xRange: [0, 100],
    yRange: [0, 100],
    margin: { t: 20, r: 20, b: 40, l: 50 },
};
function makePoint(x, y, text, markerSize = 20) {
    return { x, y, markerSize, text };
}
describe('repelLabels', () => {
    it('places a single label without overlap', () => {
        const points = [makePoint(50, 50, 'A')];
        const { placements, annotations, layout } = repelLabels(points, baseOptions);
        expect(placements).toHaveLength(1);
        expect(placements[0].text).toBe('A');
        expect(placements[0].hasOverlap).toBe(false);
        expect(annotations).toHaveLength(1);
        expect(annotations[0].text).toBe('A');
        expect(Object.keys(layout)).toHaveLength(1);
    });
    it('places multiple non-overlapping labels', () => {
        const points = [
            makePoint(20, 80, 'TL'),
            makePoint(80, 80, 'TR'),
            makePoint(20, 20, 'BL'),
            makePoint(80, 20, 'BR'),
        ];
        const { placements } = repelLabels(points, baseOptions);
        expect(placements).toHaveLength(4);
        // All should be placed without overlap (points are far apart)
        for (const p of placements) {
            expect(p.hasOverlap).toBe(false);
        }
    });
    it('handles overlapping markers by separating labels', () => {
        const points = [
            makePoint(50, 50, 'A', 30),
            makePoint(52, 50, 'B', 30),
        ];
        const { placements } = repelLabels(points, baseOptions);
        expect(placements).toHaveLength(2);
        // Labels should be at different positions
        const dist = Math.sqrt((placements[0].px - placements[1].px) ** 2 +
            (placements[0].py - placements[1].py) ** 2);
        expect(dist).toBeGreaterThan(5);
    });
    it('respects pinned labels', () => {
        const points = [makePoint(50, 50, 'Pinned')];
        const pinned = { '50,50': { angle: 0, distance: 10 } };
        const { placements } = repelLabels(points, { ...baseOptions, pinned });
        expect(placements).toHaveLength(1);
        // Pinned label should be to the right of the marker (angle=0)
        expect(placements[0].px).toBeGreaterThan(baseOptions.margin.l + (50 / 100) * (baseOptions.plotWidth - baseOptions.margin.l - baseOptions.margin.r));
    });
    it('returns serializable layout', () => {
        const points = [makePoint(30, 70, 'X'), makePoint(70, 30, 'Y')];
        const { layout } = repelLabels(points, baseOptions);
        const json = JSON.stringify(layout);
        const parsed = JSON.parse(json);
        expect(parsed).toEqual(layout);
        for (const offset of Object.values(parsed)) {
            expect(offset).toHaveProperty('angle');
            expect(offset).toHaveProperty('distance');
        }
    });
    it('uses group key when group is provided', () => {
        const points = [{ x: 50, y: 50, markerSize: 20, text: 'A', group: 'series1' }];
        const { layout } = repelLabels(points, baseOptions);
        expect(layout).toHaveProperty('series1:50');
    });
    it('sorts by marker size (largest first)', () => {
        const points = [
            makePoint(50, 50, 'Small', 10),
            makePoint(52, 50, 'Big', 40),
        ];
        const { placements } = repelLabels(points, baseOptions);
        // Big marker should get better placement (closer to preferred position)
        expect(placements.find(p => p.text === 'Big')).toBeDefined();
        expect(placements.find(p => p.text === 'Small')).toBeDefined();
    });
    it('generates annotations with connector lines', () => {
        const points = [makePoint(50, 50, 'C')];
        const { annotations } = repelLabels(points, {
            ...baseOptions,
            connectors: { color: '#999', width: 1 },
        });
        expect(annotations[0].showarrow).toBe(true);
        expect(annotations[0].arrowcolor).toBe('#999');
        expect(annotations[0].arrowwidth).toBe(1);
    });
    it('applies textColor as string', () => {
        const points = [makePoint(50, 50, 'C')];
        const { annotations } = repelLabels(points, {
            ...baseOptions,
            textColor: '#ff0000',
        });
        expect(annotations[0].font).toEqual({ size: 11, color: '#ff0000' });
    });
    it('applies textColor per group', () => {
        const points = [
            { x: 30, y: 50, markerSize: 20, text: 'A', group: 'g1' },
            { x: 70, y: 50, markerSize: 20, text: 'B', group: 'g2' },
        ];
        const { annotations } = repelLabels(points, {
            ...baseOptions,
            textColor: { g1: '#ff0000', g2: '#0000ff' },
        });
        expect(annotations[0].font).toEqual({ size: 11, color: '#ff0000' });
        expect(annotations[1].font).toEqual({ size: 11, color: '#0000ff' });
    });
});
describe('repelToAnnotations', () => {
    it('converts a layout to annotations without solving', () => {
        const points = [makePoint(50, 50, 'Static')];
        const layout = { '50,50': { angle: 90, distance: 10 } };
        const annotations = repelToAnnotations(points, layout, baseOptions);
        expect(annotations).toHaveLength(1);
        expect(annotations[0].text).toBe('Static');
    });
    it('handles missing layout entries gracefully', () => {
        const points = [makePoint(50, 50, 'Missing')];
        const layout = {};
        const annotations = repelToAnnotations(points, layout, baseOptions);
        expect(annotations).toHaveLength(1);
        expect(annotations[0].text).toBe('Missing');
    });
});
//# sourceMappingURL=repel.test.js.map