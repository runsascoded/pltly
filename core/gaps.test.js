import { describe, it, expect } from 'vitest';
import { detectGaps, splitAtGaps } from './gaps';
const getX = (d) => d.x;
describe('detectGaps', () => {
    it('returns empty for empty input', () => {
        const result = detectGaps([], getX, 10);
        expect(result).toEqual([]);
    });
    it('returns empty for single point', () => {
        const result = detectGaps([{ x: 0, value: 1 }], getX, 10);
        expect(result).toEqual([]);
    });
    it('detects gaps exceeding threshold', () => {
        const data = [
            { x: 0, value: 1 },
            { x: 5, value: 2 }, // No gap (5 < 10)
            { x: 20, value: 3 }, // Gap! (15 > 10)
            { x: 25, value: 4 }, // No gap
        ];
        const result = detectGaps(data, getX, 10);
        expect(result).toEqual([2]); // Gap starts at index 2
    });
    it('detects multiple gaps', () => {
        const data = [
            { x: 0, value: 1 },
            { x: 100, value: 2 }, // Gap at index 1
            { x: 105, value: 3 },
            { x: 300, value: 4 }, // Gap at index 3
        ];
        const result = detectGaps(data, getX, 50);
        expect(result).toEqual([1, 3]);
    });
    it('uses exact threshold', () => {
        const data = [
            { x: 0, value: 1 },
            { x: 10, value: 2 }, // Exactly at threshold - not a gap
            { x: 21, value: 3 }, // Just over threshold - gap!
        ];
        const result = detectGaps(data, getX, 10);
        expect(result).toEqual([2]);
    });
});
describe('splitAtGaps', () => {
    it('returns single segment for no gaps', () => {
        const data = [1, 2, 3, 4, 5];
        const result = splitAtGaps(data, []);
        expect(result).toEqual([[1, 2, 3, 4, 5]]);
    });
    it('splits at single gap', () => {
        const data = [1, 2, 3, 4, 5];
        const result = splitAtGaps(data, [3]);
        expect(result).toEqual([
            [1, 2, 3],
            [4, 5],
        ]);
    });
    it('splits at multiple gaps', () => {
        const data = [1, 2, 3, 4, 5, 6, 7];
        const result = splitAtGaps(data, [2, 5]);
        expect(result).toEqual([
            [1, 2],
            [3, 4, 5],
            [6, 7],
        ]);
    });
    it('handles gap at start', () => {
        const data = [1, 2, 3];
        const result = splitAtGaps(data, [0]);
        expect(result).toEqual([[1, 2, 3]]);
    });
    it('handles gap at end', () => {
        const data = [1, 2, 3];
        const result = splitAtGaps(data, [2]);
        expect(result).toEqual([
            [1, 2],
            [3],
        ]);
    });
    it('handles empty data', () => {
        const result = splitAtGaps([], []);
        expect(result).toEqual([[]]);
    });
});
//# sourceMappingURL=gaps.test.js.map