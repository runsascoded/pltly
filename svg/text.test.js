import { describe, expect, it } from 'vitest';
import { lineRuns, measureLine, splitLines, textBox } from './text.js';
/** 6px per char, 7px bold. */
const measure = (text, font) => ({ width: text.length * (font.weight ? 7 : 6), height: font.size, ascent: 10, descent: 3 });
const font = { family: 'Arial', size: 10 };
describe('splitLines / lineRuns', () => {
    it('splits on `<br>`, `<br/>` and `<BR />`', () => {
        expect(splitLines('a<br>b<br/>c<BR />')).toEqual(['a', 'b', 'c', '']);
        expect(splitLines('')).toEqual(['']);
    });
    it('balances bold within each line', () => {
        expect(splitLines('x <b>12</b> y')).toEqual(['x <b>12</b> y']);
        expect(splitLines('a<b>b<br>c</b>d')).toEqual(['a<b>b</b>', '<b>c</b>d']);
        expect(splitLines('<b>unclosed')).toEqual(['<b>unclosed</b>']);
        expect(splitLines('<b></b>')).toEqual(['']);
    });
    it('leaves other text alone', () => {
        expect(splitLines('a < b > c')).toEqual(['a < b > c']);
    });
    it('splits a line into runs', () => {
        expect(lineRuns('x <b>12</b> y')).toEqual([{ text: 'x ', bold: false }, { text: '12', bold: true }, { text: ' y', bold: false }]);
        expect(lineRuns('plain')).toEqual([{ text: 'plain', bold: false }]);
    });
});
describe('measureLine / textBox', () => {
    it('measures bold runs with the bold font', () => {
        expect(measureLine('ab', font, measure).width).toBe(12);
        expect(measureLine('ab<b>cd</b>', font, measure).width).toBe(26);
    });
    it('spans the widest line, and every line', () => {
        expect(textBox('ab<br><b>cd</b>', font, measure)).toEqual({ width: 14, height: 26, ascent: 10, lines: ['ab', '<b>cd</b>'] });
    });
});
