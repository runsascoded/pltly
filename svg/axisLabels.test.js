import { describe, it, expect } from 'vitest';
import { approxTitleDepth, axisMarginPush, labelLevelBox, placeTickLabels, rotateBox, textBox, titleOffset, titleScoot } from './axisLabels.js';
/** Deterministic text measurement: 6px per char, ascent 10, descent 3. */
const measure = (text, font) => ({ width: text.length * 6, height: font.size, ascent: 10, descent: 3 });
const font = { family: 'sans-serif', size: 12 };
const r9 = (v) => Math.round(v * 1e9) / 1e9;
const box9 = (b) => ({ left: r9(b.left), top: r9(b.top), right: r9(b.right), bottom: r9(b.bottom) });
/** x axis, line at y = 300.5 (plot bottom 300, 1px line); no tick marks → standoff 0.5. */
const xInput = (labels, extra = {}) => ({
    side: 'bottom',
    labels: labels.map(([rel, text], i) => ({ pos: 50 + rel, rel, value: i, lines: text.split('<br>') })),
    font,
    mainLinePos: 300.5,
    labelStandoff: 0.5,
    tickangle: 'auto',
    autotickangles: [0, 30, 90],
    m: labels.length > 1 ? labels[1][0] - labels[0][0] : 1,
    overflow: 'allow',
    paper: { width: 600, height: 400 },
    keepAngle: null,
    ...extra,
});
const summary = (l) => ({ x: r9(l.x), y: r9(l.y), anchor: l.anchor, rotate: l.rotate && { angle: l.rotate.angle, cx: r9(l.rotate.cx), cy: r9(l.rotate.cy) }, hidden: l.hidden });
describe('textBox / rotateBox', () => {
    it('spans the widest line and ascent → last baseline + descent, per anchor', () => {
        expect([
            textBox(['abcd'], 100, 50, 'start', font, measure),
            textBox(['abcd'], 100, 50, 'middle', font, measure),
            textBox(['ab', 'abcdef'], 100, 50, 'end', font, measure),
        ]).toEqual([
            { left: 100, right: 124, top: 40, bottom: 53 },
            { left: 88, right: 112, top: 40, bottom: 53 },
            // 2 lines: + 1.3 · 12
            { left: 64, right: 100, top: 40, bottom: 68.6 },
        ]);
    });
    it('rotates about (cx, cy) clockwise (SVG `rotate`) and re-boxes', () => {
        const b = { left: 0, right: 10, top: 0, bottom: 4 };
        expect(box9(rotateBox(b, { angle: 90, cx: 0, cy: 0 }))).toEqual({ left: -4, right: 0, top: 0, bottom: 10 });
        expect(box9(rotateBox(b, { angle: -90, cx: 5, cy: 2 }))).toEqual({ left: 3, right: 7, top: -3, bottom: 7 });
        expect(rotateBox(b, null)).toBe(b);
    });
});
describe('placeTickLabels (plotly makeLabelFns + drawLabels)', () => {
    it('explicit −45°: end-anchored, rotated about (x, y − size/2)', () => {
        const [l] = placeTickLabels(xInput([[50, 'abcd']], { tickangle: -45, autotickangles: null }), measure).labels;
        // y = line 300.5 + standoff 0.5 + size · 1
        expect(summary(l)).toEqual({ x: 100, y: 313, anchor: 'end', rotate: { angle: -45, cx: 100, cy: 307 }, hidden: false });
        expect(l.box).toEqual(rotateBox({ left: 76, right: 100, top: 303, bottom: 316 }, { angle: -45, cx: 100, cy: 307 }));
    });
    it('±90° (the attribute): `ff` 0.5 / CAP_SHIFT and the `xQ` shift; start / end anchors', () => {
        const at = (tickangle) => summary(placeTickLabels(xInput([[50, 'abcd']], { tickangle, autotickangles: null }), measure).labels[0]);
        expect([at(90), at(-90)]).toEqual([
            { x: 102.1, y: 307, anchor: 'start', rotate: { angle: 90, cx: 102.1, cy: 301 }, hidden: false },
            { x: 97.9, y: 309.4, anchor: 'end', rotate: { angle: -90, cx: 97.9, cy: 303.4 }, hidden: false },
        ]);
    });
    it('multi-line labels shift by `heightFn` (−½ the extra lines past ±60°)', () => {
        const [l] = placeTickLabels(xInput([[50, 'ab<br>cd']], { tickangle: 75, autotickangles: null }), measure).labels;
        expect(summary(l)).toEqual({ x: 100, y: 313 - 0.5 * 1.3 * 12, anchor: 'start', rotate: { angle: 75, cx: 100, cy: 307 }, hidden: false });
    });
    it("auto angle: the first `autotickangles` entry whose cosine fits the spacing, only if neighbours overlap", () => {
        const angle = (labels) => placeTickLabels(xInput(labels), measure).angle;
        // 60px labels 40px apart overlap; maxCos = 40 / √(40² + 15²) ≈ 0.936 → 30° (plotly's float)
        expect(angle([[0, 'abcdefghij'], [40, 'abcdefghij'], [80, 'abcdefghij']])).toBe(30 * Math.PI / 180 * (180 / Math.PI));
        // 20px apart: maxCos 0.8 < cos 30° → 90°
        expect(angle([[0, 'abcdefghij'], [20, 'abcdefghij'], [40, 'abcdefghij']])).toBe(90);
        // short labels with room: no overlap → 0
        expect(angle([[0, 'ab'], [40, 'ab'], [80, 'ab']])).toBe(0);
        // an automargin redraw keeps 90° without re-checking
        expect(placeTickLabels(xInput([[0, 'ab'], [40, 'ab']], { keepAngle: 90 }), measure).angle).toBe(90);
    });
    it('auto-rotated labels start-anchor; the ±90° shifts follow the attribute (`auto`), not the angle', () => {
        const { labels } = placeTickLabels(xInput([[0, 'abcdefghij'], [20, 'abcdefghij']]), measure);
        expect(summary(labels[0])).toEqual({ x: 50, y: 313, anchor: 'start', rotate: { angle: 90, cx: 50, cy: 307 }, hidden: false });
    });
    it("`hide past div`: labels leaving the figure are hidden; hidden labels measure 0 for overlaps", () => {
        const { labels, angle } = placeTickLabels(xInput([[-45, 'abcdefghij'], [0, 'abcdefgh']], { overflow: 'hide past div', m: 45 }), measure);
        // label 0: middle-anchored at x 5, 60px wide → left −25 < 0. Measured 60px it would overlap
        // label 1 (x 50 ± 24); measured 0px it doesn't, so no rotation.
        expect([angle, labels.map(l => l.hidden)]).toEqual([0, [true, false]]);
        const y = (tickangle) => placeTickLabels({
            ...xInput([[0, 'ab']]),
            side: 'left',
            labels: [{ pos: 3, rel: 3, value: 0, lines: ['ab'] }, { pos: 395, rel: 395, value: 1, lines: ['ab'] }],
            mainLinePos: 49.5,
            tickangle,
            autotickangles: null,
            overflow: 'hide past div',
        }, measure).labels.map(l => l.hidden);
        // y label at 3: text top 3 + 4.2 − 10 = −2.8 < 0, hidden; `tickangle: 0` gets size/4 (3px) of
        // slack (plotly's check), so it stays. The one at 395 overflows the bottom (402.2 > 400) either way.
        expect([y('auto'), y(0)]).toEqual([[true, true], [false, true]]);
    });
});
describe('labelLevelBox / axisMarginPush / titleScoot', () => {
    const placed = (box, hidden = false) => ({ x: 0, y: 0, anchor: 'middle', lines: ['a'], rotate: null, box, hidden });
    it('unions visible label boxes; with none, the zero-size label anchor', () => {
        expect(labelLevelBox([placed({ left: 10, right: 30, top: 305, bottom: 320 }), placed({ left: 40, right: 90, top: 302, bottom: 380 }), placed({ left: 0, right: 900, top: 0, bottom: 999 }, true)], 'bottom', 300.5, 0.5))
            .toEqual({ left: 10, right: 90, top: 302, bottom: 380, width: 80, height: 78 });
        expect(labelLevelBox([], 'bottom', 300.5, 0.5)).toEqual({ left: 0, right: 0, top: 301, bottom: 301, width: 0, height: 0 });
    });
    it('x push: label depth below the plot (+ title), and left/right overhang', () => {
        expect(axisMarginPush({
            side: 'bottom',
            edge: 0,
            llbbox: { left: 40, right: 580, top: 310, bottom: 390, width: 540, height: 80 },
            pos: 300,
            offset: 60,
            length: 500,
            outsideTickLen: 0,
            title: { text: 'T', fontSize: 14 },
        })).toEqual({ x: 0, y: 0, l: 20, r: 20, t: 0, b: 104, xl: 0, xr: 1 });
        // no labels: the outside tick length
        expect(axisMarginPush({ side: 'bottom', edge: 0, llbbox: { left: 0, right: 0, top: 301, bottom: 301, width: 0, height: 0 }, pos: 300, offset: 60, length: 500, outsideTickLen: 5, title: null }))
            .toEqual({ x: 0, y: 0, l: 0, r: 0, t: 0, b: 5 });
    });
    it('y push: label depth left of the plot (+ a 2-line title), and top/bottom overhang', () => {
        expect(axisMarginPush({
            side: 'left',
            edge: 0,
            llbbox: { left: 10, right: 58, top: 15, bottom: 330, width: 48, height: 315 },
            pos: 60,
            offset: 20,
            length: 300,
            outsideTickLen: 0,
            title: { text: 'a<br>b', fontSize: 12 },
        })).toEqual({ x: 0, y: 0, l: 50 + approxTitleDepth('a<br>b', 12), r: 0, t: 5, b: 10, yt: 1, yb: 0 });
        expect([approxTitleDepth('a', 14), approxTitleDepth('a<br>b', 14)]).toEqual([14, 14 * 2 * 1.3]);
    });
    it('a right y axis pushes the right margin, with `title.standoff` after the labels', () => {
        const right = { side: 'right', edge: 1, llbbox: { left: 502, right: 540, top: 25, bottom: 310, width: 38, height: 285 }, pos: 500, offset: 20, length: 300, outsideTickLen: 0 };
        expect([
            axisMarginPush({ ...right, title: null }),
            axisMarginPush({ ...right, title: { text: 'T', fontSize: 14 } }),
            axisMarginPush({ ...right, title: { text: 'T', fontSize: 14, standoff: 5 } }),
        ].map(p => ({ x: p.x, l: p.l, r: p.r }))).toEqual([
            { x: 1, l: 0, r: 40 },
            { x: 1, l: 0, r: 40 + 14 },
            { x: 1, l: 0, r: 40 + 14 * 0.7 + 5 },
        ]);
    });
    it("titles sit a fixed distance from the axis's edge, or `standoff` after its labels", () => {
        const axis = { depth: 40, linewidth: 3, showticklabels: true };
        const at = (title) => ['bottom', 'left', 'right'].map(side => r9(titleOffset(side, title, axis)));
        // 10 + 1.5 · 10 + (3 − 1), then 1.5 / 0.5 / 1 font sizes for the labels
        expect(at({ text: 'T', fontSize: 10 })).toEqual([42, 32, 37]);
        // left titles read upwards: their baseline is on the plot's side of the text
        expect(at({ text: 'a<br>b', fontSize: 10, standoff: 5 })).toEqual([52, 61.5, 52]);
    });
    it('titles move off overlapping labels (+2px), bounded by the figure', () => {
        const paper = { width: 600, height: 400 };
        const label = placed({ left: 200, right: 300, top: 310, bottom: 340 });
        expect(titleScoot('bottom', { left: 250, right: 350, top: 330, bottom: 345 }, [label], paper)).toEqual([0, 12]);
        expect(titleScoot('bottom', { left: 250, right: 350, top: 342.5, bottom: 360 }, [label], paper)).toEqual([0, 0]);
        // at most to the bottom edge: 400 − 395 = 5
        expect(titleScoot('bottom', { left: 250, right: 350, top: 330, bottom: 395 }, [label], paper)).toEqual([0, 5]);
        // already past it: moved back up
        expect(titleScoot('bottom', { left: 250, right: 350, top: 395, bottom: 410 }, [label], paper)).toEqual([0, -10]);
        const yLabel = placed({ left: 30, right: 58, top: 120, bottom: 135 });
        expect(titleScoot('left', { left: 20, right: 34, top: 100, bottom: 200 }, [yLabel], paper)).toEqual([-6, 0]);
    });
});
