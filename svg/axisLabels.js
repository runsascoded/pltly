const { abs, cos, max, min, PI, sin, sqrt } = Math;
// plotly: src/constants/alignment.ts
const LINE_SPACING = 1.3;
const MID_SHIFT = 0.35;
const CAP_SHIFT = 0.7;
/** plotly: plots/cartesian/layout_attributes.ts `autotickangles` default. */
export const DEFAULT_AUTOTICKANGLES = [0, 30, 90];
/** plotly: lib/index.ts#bBoxIntersect */
function bBoxIntersect(a, b, pad = 0) {
    return a.left <= b.right + pad && b.left <= a.right + pad && a.top <= b.bottom + pad && b.top <= a.bottom + pad;
}
/** A text's box (all lines), before its transform. `x`/`y`: first line's anchor/baseline. */
export function textBox(lines, x, y, anchor, font, measure) {
    let left = Infinity;
    let right = -Infinity;
    let ascent = 0.8 * font.size;
    let descent = 0.2 * font.size;
    lines.forEach((line, i) => {
        const m = measure(line, font);
        if (i === 0) {
            ascent = m.ascent ?? ascent;
            descent = m.descent ?? descent;
        }
        const l = anchor === 'start' ? x : anchor === 'middle' ? x - m.width / 2 : x - m.width;
        left = min(left, l);
        right = max(right, l + m.width);
    });
    return { left, right, top: y - ascent, bottom: y + (lines.length - 1) * LINE_SPACING * font.size + descent };
}
/** Axis-aligned box of `b` rotated by `angle` degrees (SVG `rotate`, clockwise) about `(cx, cy)`. */
export function rotateBox(b, r) {
    if (!r)
        return b;
    const a = r.angle * PI / 180;
    const c = cos(a);
    const s = sin(a);
    const pts = [[b.left, b.top], [b.right, b.top], [b.left, b.bottom], [b.right, b.bottom]]
        .map(([x, y]) => [r.cx + (x - r.cx) * c - (y - r.cy) * s, r.cy + (x - r.cx) * s + (y - r.cy) * c]);
    const xs = pts.map(p => p[0]);
    const ys = pts.map(p => p[1]);
    return { left: min(...xs), right: max(...xs), top: min(...ys), bottom: max(...ys) };
}
/**
 * plotly: axes.ts#makeLabelFns, outside labels on the axis's default side (x bottom, y left), no
 * `ticklabelposition` / `ticklabelshift` / `ticklabelstandoff`. `attrAngle` is the `tickangle`
 * attribute (the ±90° shifts key off it, even when an auto angle is applied).
 */
function labelFns(letter, shift, labelStandoff, attrAngle) {
    const isNum = typeof attrAngle === 'number';
    if (letter === 'x') {
        // endSide (bottom, outside): flipIt = 1
        const y0 = shift + labelStandoff;
        let ff = 1;
        let xQ = 0;
        if (isNum && abs(attrAngle) === 90) {
            ff = attrAngle === -90 ? CAP_SHIFT : 0.5;
            xQ = (MID_SHIFT / 2) * (attrAngle / 90);
        }
        return {
            xFn: (fs) => xQ * fs,
            yFn: (fs) => y0 + fs * ff,
            anchorFn: (a) => (!a || a === 180) ? 'middle' : a < 0 ? 'end' : 'start',
            heightFn: (a, h) => (a < -60 || a > 60) ? -0.5 * h : 0,
        };
    }
    // left, outside: flipIt = 1
    let ff = 0;
    if (isNum && abs(attrAngle) === 90)
        ff = attrAngle === -90 ? CAP_SHIFT : 0.5;
    return {
        xFn: (fs) => shift - (labelStandoff + fs * ff),
        yFn: (fs) => fs * MID_SHIFT,
        anchorFn: (a) => abs(a) === 90 ? 'middle' : 'end',
        heightFn: (a, h) => a < -30 ? -h : a < 30 ? -0.5 * h : 0,
    };
}
/**
 * Place an axis's tick labels. plotly: axes.ts#drawLabels (`positionLabels`, `fixLabelOverlaps`,
 * `_adjustTickLabelsOverflow`).
 */
export function placeTickLabels(input, measure) {
    const { letter, labels, font, tickangle, paper } = input;
    const fs = font.size;
    const fns = labelFns(letter, input.mainLinePos, input.labelStandoff, tickangle);
    const position = (angle) => {
        const a = typeof angle === 'number' ? angle : 0;
        const anchor = fns.anchorFn(a);
        const placed = labels.map(l => {
            // plotly `transFn`: translate(pos, 0) (x) / translate(0, pos) (y)
            const [tx, ty] = letter === 'x' ? [l.pos, 0] : [0, l.pos];
            const x = tx + fns.xFn(fs);
            const y0 = ty + fns.yFn(fs);
            const anchorHeight = fns.heightFn(a, (l.lines.length - 1) * LINE_SPACING * fs);
            const rotate = a !== 0 ? { angle: a, cx: x, cy: y0 - fs / 2 } : null;
            const y = y0 + anchorHeight;
            const box = rotateBox(textBox(l.lines, x, y, anchor, font, measure), rotate);
            return { x, y, anchor, lines: l.lines, rotate, box, hidden: false };
        });
        // plotly `_adjustTickLabelsOverflow`, 'hide past div' (the figure bounds)
        if (input.overflow !== 'allow') {
            for (const p of placed) {
                const bb = p.box;
                p.hidden = letter === 'x'
                    ? bb.right > paper.width || bb.left < 0
                    : bb.bottom > paper.height || bb.top + (tickangle !== 0 ? 0 : fs / 4) < 0;
            }
        }
        return placed;
    };
    if (input.keepAngle !== null)
        return { labels: position(input.keepAngle), angle: input.keepAngle };
    let placed = position(tickangle);
    let autoangle = null;
    if (labels.length && input.autotickangles) {
        const angles = input.autotickangles;
        autoangle = angles[0];
        const maxLines = max(1, ...labels.map(l => l.lines.length));
        // unrotated widths (a hidden label measures 0: plotly measures its `display: none` clone)
        const lbb = labels.map((l, i) => {
            const w = placed[i].hidden ? 0 : max(...l.lines.map(line => measure(line, font).width));
            return { top: 0, bottom: 10, left: l.rel - w / 2, right: l.rel + w / 2 + 2 };
        });
        const n = labels.length;
        const tickSpacing = abs((labels[n - 1].value - labels[0].value) * input.m) / (n - 1);
        const adjacent = tickSpacing;
        const opposite = fs * 1.25 * maxLines;
        const maxCos = adjacent / sqrt(adjacent ** 2 + opposite ** 2);
        const radians = angles.map(d => d * PI / 180);
        let angleRadians = radians.find(r => abs(cos(r)) <= maxCos);
        if (angleRadians === undefined) {
            angleRadians = radians.reduce((cur, next) => abs(cos(cur)) < abs(cos(next)) ? cur : next, radians[0]);
        }
        const newAngle = angleRadians * (180 / PI);
        for (let i = 0; i < lbb.length - 1; i++) {
            if (bBoxIntersect(lbb[i], lbb[i + 1])) {
                autoangle = newAngle;
                break;
            }
        }
        if (autoangle)
            placed = position(autoangle);
    }
    const angle = autoangle === null ? (typeof tickangle === 'number' ? tickangle : 0) : autoangle;
    return { labels: placed, angle };
}
/** plotly: axes.ts#calcLabelLevelBbox — union of the visible labels' boxes; with none, the label
 *  anchor of a zero-size label (`labelFns` at font size 0). */
export function labelLevelBox(placed, letter, mainLinePos, labelStandoff) {
    const visible = placed.filter(p => !p.hidden);
    let b;
    if (visible.length) {
        b = {
            left: min(...visible.map(p => p.box.left)),
            right: max(...visible.map(p => p.box.right)),
            top: min(...visible.map(p => p.box.top)),
            bottom: max(...visible.map(p => p.box.bottom)),
        };
    }
    else {
        const fns = labelFns(letter, mainLinePos, labelStandoff, 'auto');
        const x = fns.xFn(0);
        const y = fns.yFn(0);
        b = { left: x, right: x, top: y, bottom: y };
    }
    return { ...b, width: b.right - b.left, height: b.bottom - b.top };
}
/** plotly: axes.ts#approxTitleDepth (no `title.standoff`). */
export function approxTitleDepth(text, fontSize) {
    const extraLines = (text.match(/<br\s*\/?>/gi) ?? []).length;
    return extraLines ? fontSize * (extraLines + 1) * LINE_SPACING : fontSize;
}
/** The axis's margin push. plotly: axes.ts#drawOne (`ax.automargin`, bottom x / left y). */
export function axisMarginPush(a) {
    const { llbbox, pos } = a;
    const push = { x: 0, y: 0, l: 0, r: 0, t: 0, b: 0 };
    if (a.letter === 'x') {
        push.b = max(llbbox.width > 0 ? llbbox.bottom - pos : 0, a.outsideTickLen);
        if (llbbox.width > 0) {
            const rExtra = llbbox.right - (a.offset + a.length);
            if (rExtra > 0) {
                push.xr = 1;
                push.r = rExtra;
            }
            const lExtra = a.offset - llbbox.left;
            if (lExtra > 0) {
                push.xl = 0;
                push.l = lExtra;
            }
        }
        if (a.title)
            push.b += approxTitleDepth(a.title.text, a.title.fontSize);
    }
    else {
        push.l = max(llbbox.height > 0 ? pos - llbbox.left : 0, a.outsideTickLen);
        if (llbbox.height > 0) {
            const bExtra = llbbox.bottom - (a.offset + a.length);
            if (bExtra > 0) {
                push.yb = 0;
                push.b = bExtra;
            }
            const tExtra = a.offset - llbbox.top;
            if (tExtra > 0) {
                push.yt = 1;
                push.t = tExtra;
            }
        }
        if (a.title)
            push.l += approxTitleDepth(a.title.text, a.title.fontSize);
    }
    return push;
}
/**
 * The axis title's shift away from overlapping labels. plotly: titles/index.ts#draw `scootTitle`
 * (`avoid.side` bottom for x, left for y; pad 2; bounded by the figure edge). Returns the `[dx, dy]`
 * translate.
 */
export function titleScoot(letter, titleBox, labels, paper) {
    const pad = 2;
    const side = letter === 'x' ? 'bottom' : 'left';
    const backside = letter === 'x' ? 'top' : 'right';
    const shiftSign = letter === 'x' ? 1 : -1;
    const paperbb = { left: 0, top: 0, right: paper.width, bottom: paper.height };
    const maxshift = shiftSign * (paperbb[side] - titleBox[side]);
    let shift = 0;
    if (maxshift < 0) {
        shift = maxshift;
    }
    else {
        for (const l of labels) {
            // (hidden labels measure as an empty box far from the plot)
            if (l.hidden)
                continue;
            if (bBoxIntersect(titleBox, l.box, pad))
                shift = max(shift, shiftSign * (l.box[side] - titleBox[backside]) + pad);
        }
        shift = min(maxshift, shift);
    }
    if (!(shift > 0 || maxshift < 0))
        return [0, 0];
    return letter === 'x' ? [0, shift] : [-shift, 0];
}
