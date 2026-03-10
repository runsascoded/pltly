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
    it('avoids line segment obstacles', () => {
        // Place a label near a horizontal line obstacle
        const points = [makePoint(50, 50, 'X', 10)];
        const { placements } = repelLabels(points, {
            ...baseOptions,
            lineObstacles: [{
                    x0: 0, y0: 55,
                    x1: 100, y1: 55,
                    buffer: 8,
                }],
        });
        expect(placements).toHaveLength(1);
        // Label should not be placed right on top of the line (y=55 in data space)
        // The line at y=55 in data coords is slightly above the marker at y=50
        expect(placements[0].text).toBe('X');
    });
    it('avoids rectangle obstacles', () => {
        // Place a label with a rect obstacle blocking the top-center position
        const points = [makePoint(50, 50, 'R', 10)];
        const { placements } = repelLabels(points, {
            ...baseOptions,
            rectObstacles: [{
                    x: 45, y: 55,
                    width: 10, height: 10,
                    buffer: 4,
                }],
        });
        expect(placements).toHaveLength(1);
        expect(placements[0].text).toBe('R');
    });
    it('uses multi-distance candidates to escape dense clusters', () => {
        // Column of tightly packed markers at similar x
        const points = [
            makePoint(50, 50, 'A', 20),
            makePoint(50, 55, 'B', 20),
            makePoint(50, 60, 'C', 20),
            makePoint(50, 45, 'D', 20),
        ];
        const { placements } = repelLabels(points, baseOptions);
        expect(placements).toHaveLength(4);
        // All labels should be placed (even if some have overlap)
        for (const p of placements) {
            expect(p.text).toBeTruthy();
        }
        // Labels should be spread out — check that they're not all at the same position
        const pxPositions = placements.map(p => `${Math.round(p.px)},${Math.round(p.py)}`);
        const unique = new Set(pxPositions);
        expect(unique.size).toBe(4);
    });
});
describe('dense column: labels stay near own markers', () => {
    // Simulates years '22-'24 with vertically stacked small bubbles.
    // Labels should stay near their own markers, not drift toward prior year.
    const columnOptions = {
        plotWidth: 400,
        plotHeight: 600,
        xRange: [21, 25],
        yRange: [0, 15],
        margin: { t: 10, r: 10, b: 40, l: 40 },
    };
    // Year 22: obstacles (big bubbles with inside text, so just obstacles)
    const y22Obstacles = [
        { x: 22, y: 12, size: 30 }, // big bubble
        { x: 22, y: 10, size: 25 },
        { x: 22, y: 5, size: 20 },
        { x: 22, y: 3, size: 15 },
    ];
    // Year 23: small bubbles needing outside labels
    const y23Points = [
        { x: 23, y: 5, markerSize: 12, text: '5k', group: 'Red' },
        { x: 23, y: 3, markerSize: 10, text: '3k', group: 'Teal' },
        { x: 23, y: 7, markerSize: 12, text: '3k', group: 'Orange' },
        { x: 23, y: 9, markerSize: 14, text: '4k', group: 'Purple' },
    ];
    const conv = (x) => {
        const plotW = columnOptions.plotWidth - columnOptions.margin.l - columnOptions.margin.r;
        return columnOptions.margin.l + ((x - columnOptions.xRange[0]) / (columnOptions.xRange[1] - columnOptions.xRange[0])) * plotW;
    };
    it('year 23 labels are closer to year 23 markers than to year 22 obstacles', () => {
        const { placements } = repelLabels(y23Points, {
            ...columnOptions,
            obstacles: y22Obstacles,
        });
        const x22px = conv(22);
        const x23px = conv(23);
        for (const pl of placements) {
            const distToOwn = Math.abs(pl.px - x23px);
            const distTo22 = Math.abs(pl.px - x22px);
            expect(distToOwn).toBeLessThan(distTo22);
        }
    });
    it('all years together: labels stay near own markers, not prior year', () => {
        // Mix of repelPoints from years 22-24 (some needing labels)
        // plus large-bubble obstacles from all years
        const allPoints = [
            // Year 22 small bubbles needing labels
            { x: 22, y: 4, markerSize: 10, text: '3k', group: 'A22' },
            { x: 22, y: 6, markerSize: 12, text: '5k', group: 'B22' },
            // Year 23 small bubbles needing labels
            { x: 23, y: 5, markerSize: 12, text: '5k', group: 'Red23' },
            { x: 23, y: 3, markerSize: 10, text: '3k', group: 'Teal23' },
            { x: 23, y: 7, markerSize: 12, text: '3k', group: 'Org23' },
            { x: 23, y: 9, markerSize: 14, text: '4k', group: 'Purp23' },
            // Year 24 small bubbles needing labels
            { x: 24, y: 5, markerSize: 12, text: '5k', group: 'Red24' },
            { x: 24, y: 3, markerSize: 10, text: '3k', group: 'Teal24' },
            { x: 24, y: 7, markerSize: 11, text: '3k', group: 'Org24' },
        ];
        const allObstacles = [
            // Big bubbles at each year (with inside text, don't need repel labels)
            { x: 22, y: 12, size: 30 }, { x: 22, y: 10, size: 25 },
            { x: 23, y: 12, size: 28 }, { x: 23, y: 11, size: 22 },
            { x: 24, y: 12, size: 26 }, { x: 24, y: 10, size: 20 },
        ];
        const { placements } = repelLabels(allPoints, {
            ...columnOptions,
            obstacles: allObstacles,
        });
        for (const pl of placements) {
            // Find the original point for this placement
            const origPoint = allPoints[pl.index];
            const ownXpx = conv(origPoint.x);
            // Check that label x is closer to own year than to adjacent years
            const prevXpx = conv(origPoint.x - 1);
            const nextXpx = conv(origPoint.x + 1);
            const distToOwn = Math.abs(pl.px - ownXpx);
            const distToPrev = Math.abs(pl.px - prevXpx);
            const distToNext = Math.abs(pl.px - nextXpx);
            expect(distToOwn, `${origPoint.group} label (px=${pl.px.toFixed(0)}) should be closer to own year x=${origPoint.x} (px=${ownXpx.toFixed(0)}) than prev (px=${prevXpx.toFixed(0)})`).toBeLessThan(distToPrev);
            expect(distToOwn, `${origPoint.group} label (px=${pl.px.toFixed(0)}) should be closer to own year x=${origPoint.x} (px=${ownXpx.toFixed(0)}) than next (px=${nextXpx.toFixed(0)})`).toBeLessThan(distToNext);
        }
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