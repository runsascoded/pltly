/**
 * Bar labels (`text` / `texttemplate`): which text, inside or outside, in what font, and the
 * transform that places, shrinks and turns it.
 *
 * Source (tripwire rule): plotly `src/traces/bar/plot.ts` (`appendBarText`, `textfitsInsideBar`,
 * `toMoveInsideBar`, `toMoveOutsideBar`, `getRotatedTextSize`, `getText`, `calcTexttemplate`),
 * `src/traces/bar/style.ts` (`getInsideTextFont`, `getOutsideTextFont`),
 * `src/traces/bar/uniform_text.ts`, `src/lib/index.ts` (`getTextTransform`, `ensureUniformFontSize`).
 *
 * Not covered (callers reject these attributes): `marker.cornerradius`, `insidetextfont` /
 * `outsidetextfont`, per-bar `textposition` / `texttemplate`, log axes.
 */
import { contrast, textShadow } from '../core/color.js';
import { LINE_SPACING, templateString, textBox } from './text.js';
const { PI, abs, cos, floor, max, min, sin } = Math;
/** plotly: traces/bar/constants.ts */
const TEXTPAD = 3;
const at = (v, i) => Array.isArray(v) ? v[i] : v;
/** plotly: bar/helpers.ts#coerceString */
const toText = (v) => typeof v === 'number' ? String(v) : typeof v === 'string' ? v : '';
function labelText(t, { i, isHorizontal, labels, pos, size }) {
    if (!t.texttemplate)
        return toText(at(t.text, i));
    const { pos: posLabel, size: sizeLabel } = labels();
    const [x, y] = isHorizontal ? [size, pos] : [pos, size];
    const [xLabel, yLabel] = isHorizontal ? [sizeLabel, posLabel] : [posLabel, sizeLabel];
    const text = at(t.text, i);
    const data = { label: pos, value: size, x: t.x ? t.x[i] : x, y: t.y ? t.y[i] : y };
    // an array's elements as they are (`''`: no label); else `''` is missing, which the template fills with "-"
    if (Array.isArray(t.text) ? text !== undefined : text || text === 0)
        data.text = text;
    if (t.customdata?.[i])
        data.customdata = t.customdata[i];
    return templateString(t.texttemplate, data, { xLabel, yLabel, labelLabel: posLabel, valueLabel: sizeLabel });
}
/** Whether the label fits as is, turned 90°, or shrunk to the bar's width (height for `h`). */
function fitsInside(barWidth, barHeight, w, h, isHorizontal) {
    if (barWidth < 0 || barHeight < 0)
        return false;
    return (w <= barWidth && h <= barHeight)
        || (w <= barHeight && h <= barWidth)
        || (isHorizontal ? barWidth >= w * (barHeight / h) : barHeight >= h * (barWidth / w));
}
function rotatedSize(w, h, angle) {
    const a = angle * PI / 180;
    const s = abs(sin(a));
    const c = abs(cos(a));
    return { x: w * c + h * s, y: w * s + h * c };
}
const dirSign = (a, b) => a < b ? 1 : -1;
/** Space between an inside label and its bar's edges: plotly's `TEXTPAD`, or with `layout.bartextpad: 'scaled'`
 *  (pltly's) at most a tenth of the bar's thickness, so a label in a thin bar can fill most of it. */
function insidePad({ x0, x1, y0, y1 }, isHorizontal, scaled) {
    return scaled ? min(TEXTPAD, 0.1 * (isHorizontal ? abs(y1 - y0) : abs(x1 - x0))) : TEXTPAD;
}
function placeInside({ x0, x1, y0, y1 }, w, h, isHorizontal, constrained, textangle, anchor, padding, autoAngle) {
    let lx = abs(x1 - x0);
    let ly = abs(y1 - y0);
    const pad = lx > 2 * padding && ly > 2 * padding ? padding : 0;
    lx -= 2 * pad;
    ly -= 2 * pad;
    let angle = textangle === 'auto' ? 0 : textangle;
    if (textangle === 'auto' && !(w <= lx && h <= ly) && (!(w > ly || h > lx) || w < h !== lx < ly))
        angle = autoAngle;
    const t = rotatedSize(w, h, angle);
    const scale = constrained ? min(1, lx / t.x, ly / t.y) : 1;
    let targetX = (x0 + x1) / 2;
    let targetY = (y0 + y1) / 2;
    let [dx, dy] = [0, 0];
    if (anchor !== 'middle') {
        // the label's near edge sits `pad` inside the bar's base (`start`) or end
        const toward = anchor === 'start' ? 1 : -1;
        if (isHorizontal) {
            const dir = toward * dirSign(x0, x1);
            targetX = (toward === 1 ? x0 : x1) + dir * pad;
            dx = dir * t.x / 2;
        }
        else {
            const dir = toward * dirSign(y0, y1);
            targetY = (toward === 1 ? y0 : y1) + dir * pad;
            dy = dir * t.y / 2;
        }
    }
    return { targetX, targetY, dx, dy, scale, angle };
}
function placeOutside({ x0, x1, y0, y1 }, w, h, isHorizontal, constrained, textangle) {
    const thickness = isHorizontal ? abs(y1 - y0) : abs(x1 - x0);
    const pad = thickness > 2 * TEXTPAD ? TEXTPAD : 0;
    const scale = constrained ? min(1, thickness / (isHorizontal ? h : w)) : 1;
    const angle = textangle === 'auto' ? 0 : textangle;
    const t = rotatedSize(w, h, angle);
    const [dirX, dirY] = [-dirSign(x1, x0), dirSign(y0, y1)];
    return isHorizontal
        ? { targetX: x1 + dirX * pad, targetY: (y0 + y1) / 2, dx: dirX * t.x / 2, dy: 0, scale, angle }
        : { targetX: (x0 + x1) / 2, targetY: y1 + dirY * pad, dx: 0, dy: dirY * t.y / 2, scale, angle };
}
/** Whether `t` can have labels at all (plotly's default `textposition` is `'auto'`). */
export const hasBarText = (t) => t.textposition !== 'none' && (!!t.texttemplate || (t.text !== undefined && t.text !== ''));
/** `minSize`: at least this font size (`uniformtext.minsize`), before shrinking to fit. */
const textFont = (family, size, color, shadow) => {
    const s = textShadow(shadow, color);
    return s ? { family, size, color, shadow: s } : { family, size, color };
};
export function barText(t, args, layoutFont, measure, minSize = 0) {
    const { i, box, isHorizontal, isBlank, outmost, barColor } = args;
    const wanted = t.textposition ?? 'auto';
    const { x0, x1, y0, y1 } = box;
    if (wanted !== 'outside' && (isBlank || x0 === x1 || y0 === y1))
        return null;
    const text = labelText(t, args);
    if (!text)
        return null;
    const family = t.textfont?.family ?? layoutFont.family;
    const size = max(at(t.textfont?.size, i) ?? layoutFont.size, minSize);
    const box0 = textBox(text, { family, size }, measure);
    const { width, lines } = box0;
    if (!width)
        return null;
    // `scaledPad`: fit what shows (the glyphs), not the line, so a label turned in a thin bar can fill it
    const ink = args.scaledPad ? box0.ink : undefined;
    const height = ink ? (lines.length - 1) * LINE_SPACING * size + ink.ascent + ink.descent : box0.height;
    const ascent = ink ? ink.ascent : box0.ascent;
    const padding = insidePad(box, isHorizontal, args.scaledPad);
    let position = 'inside';
    if (outmost) {
        if (wanted === 'outside')
            position = 'outside';
        else if (wanted === 'auto' && !fitsInside(abs(x1 - x0) - 2 * padding, abs(y1 - y0) - 2 * padding, width, height, isHorizontal))
            position = 'outside';
    }
    const constraintext = t.constraintext ?? 'both';
    const constrained = constraintext === 'both' || constraintext === position;
    const textangle = t.textangle ?? 'auto';
    const { targetX, targetY, dx, dy, scale, angle } = position === 'outside'
        ? placeOutside(box, width, height, isHorizontal, constrained, textangle)
        : placeInside(box, width, height, isHorizontal, constrained, textangle, t.insidetextanchor ?? 'end', padding, args.autoAngle ?? 90);
    if (!(scale > 0))
        return null;
    // `text-anchor: middle`: centered on x = 0
    const cy = height / 2 - ascent;
    return {
        i,
        position,
        lines,
        font: textFont(family, size, at(t.textfont?.color, i) ?? (position === 'inside' ? contrast(barColor) : layoutFont.color), at(t.textfont?.shadow, i)),
        x: targetX + scale * dx,
        y: targetY + scale * (dy - cy),
        scale,
        angle,
        cx: 0,
        cy,
        dx,
        dy,
        width,
        height,
    };
}
/** Where a label shows, in pixels: its box, scaled and turned as drawn (`BarLabel`'s transform), for overlap checks. */
export function barTextBox({ x, y, scale, angle, cy, width, height }) {
    const a = angle * PI / 180;
    const w = scale * (abs(width * cos(a)) + abs(height * sin(a))) / 2;
    const h = scale * (abs(width * sin(a)) + abs(height * cos(a))) / 2;
    // (turned about its center, (0, cy) before the scale)
    const yc = y + scale * cy;
    return { left: x - w, right: x + w, top: yc - h, bottom: yc + h };
}
/**
 * `layout.uniformtext`: labels at the size of the smallest in their `scope` (all bar traces', their trace's, or
 * their own). Labels that had to shrink below `minsize` to fit don't count; they're dropped (`'hide'`), or drawn
 * at their scope's size anyway (`'show'`; `minsize` when no label of it fits).
 */
export function uniformBarTexts(traces, { mode, minsize = 0, scope = 'plot' }) {
    const size = (t) => t.scale * t.font.size;
    const fits = (t) => size(t) >= minsize;
    const shared = (texts) => {
        const fit = texts.filter(fits);
        return fit.length ? min(...fit.map(size)) : minsize;
    };
    const plot = scope === 'plot' ? shared(traces.flat()) : 0;
    return traces.map(texts => {
        const trace = scope === 'trace' ? shared(texts) : 0;
        return texts.filter(t => mode === 'show' || fits(t)).map(t => {
            const common = scope === 'plot' ? plot : scope === 'trace' ? trace : shared([t]);
            return rescaled(t, min(1, common / t.font.size));
        });
    });
}
/** A label drawn at another `scale`, keeping the point it keeps at any (by its bar's edge, or center). */
export function rescaled(t, scale) {
    const k = scale - t.scale;
    return { ...t, scale, x: t.x + k * t.dx, y: t.y + k * (t.dy - t.cy) };
}
/** `layout.bartextminsize`: a label's smaller sizes, from its own down to `minsize` px, in 0.5px steps. */
export function shrunkBarTexts(t, minsize) {
    const steps = floor((t.scale * t.font.size - minsize) / 0.5 + 1e-9);
    return Array.from({ length: max(0, steps) }, (_, j) => rescaled(t, t.scale - (j + 1) * 0.5 / t.font.size));
}
