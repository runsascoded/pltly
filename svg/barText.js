/**
 * Bar labels (`text` / `texttemplate`): which text, inside or outside, in what font, and the
 * transform that places, shrinks and turns it.
 *
 * Source (tripwire rule): plotly `src/traces/bar/plot.ts` (`appendBarText`, `textfitsInsideBar`,
 * `toMoveInsideBar`, `toMoveOutsideBar`, `getRotatedTextSize`, `getText`, `calcTexttemplate`),
 * `src/traces/bar/style.ts` (`getInsideTextFont`, `getOutsideTextFont`),
 * `src/lib/index.ts#getTextTransform`.
 *
 * Not covered (callers reject these attributes): `marker.cornerradius`, `uniformtext`,
 * `insidetextfont` / `outsidetextfont`, per-bar `textposition` / `texttemplate`, log axes.
 */
import { contrast } from './color';
import { templateString, textBox } from './text';
const { PI, abs, cos, min, sin } = Math;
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
    if (text || text === 0)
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
function placeInside({ x0, x1, y0, y1 }, w, h, isHorizontal, constrained, textangle, anchor) {
    let lx = abs(x1 - x0);
    let ly = abs(y1 - y0);
    const pad = lx > 2 * TEXTPAD && ly > 2 * TEXTPAD ? TEXTPAD : 0;
    lx -= 2 * pad;
    ly -= 2 * pad;
    let angle = textangle === 'auto' ? 0 : textangle;
    if (textangle === 'auto' && !(w <= lx && h <= ly) && (!(w > ly || h > lx) || w < h !== lx < ly))
        angle = 90;
    const t = rotatedSize(w, h, angle);
    const scale = constrained ? min(1, lx / t.x, ly / t.y) : 1;
    let targetX = (x0 + x1) / 2;
    let targetY = (y0 + y1) / 2;
    if (anchor !== 'middle') {
        // the label's near edge sits `pad` inside the bar's base (`start`) or end
        const toward = anchor === 'start' ? 1 : -1;
        if (isHorizontal)
            targetX = (toward === 1 ? x0 : x1) + toward * dirSign(x0, x1) * (pad + scale * t.x / 2);
        else
            targetY = (toward === 1 ? y0 : y1) + toward * dirSign(y0, y1) * (pad + scale * t.y / 2);
    }
    return { targetX, targetY, scale, angle };
}
function placeOutside({ x0, x1, y0, y1 }, w, h, isHorizontal, constrained, textangle) {
    const thickness = isHorizontal ? abs(y1 - y0) : abs(x1 - x0);
    const pad = thickness > 2 * TEXTPAD ? TEXTPAD : 0;
    const scale = constrained ? min(1, thickness / (isHorizontal ? h : w)) : 1;
    const angle = textangle === 'auto' ? 0 : textangle;
    const t = rotatedSize(w, h, angle);
    return isHorizontal
        ? { targetX: x1 - dirSign(x1, x0) * (pad + scale * t.x / 2), targetY: (y0 + y1) / 2, scale, angle }
        : { targetX: (x0 + x1) / 2, targetY: y1 + dirSign(y0, y1) * (pad + scale * t.y / 2), scale, angle };
}
/** Whether `t` can have labels at all (plotly's default `textposition` is `'auto'`). */
export const hasBarText = (t) => t.textposition !== 'none' && (!!t.texttemplate || (t.text !== undefined && t.text !== ''));
export function barText(t, args, layoutFont, measure) {
    const { i, box, isHorizontal, isBlank, outmost, barColor } = args;
    const wanted = t.textposition ?? 'auto';
    const { x0, x1, y0, y1 } = box;
    if (wanted !== 'outside' && (isBlank || x0 === x1 || y0 === y1))
        return null;
    const text = labelText(t, args);
    if (!text)
        return null;
    const family = t.textfont?.family ?? layoutFont.family;
    const size = at(t.textfont?.size, i) ?? layoutFont.size;
    const { width, height, ascent, lines } = textBox(text, { family, size }, measure);
    if (!width)
        return null;
    let position = 'inside';
    if (outmost) {
        if (wanted === 'outside')
            position = 'outside';
        else if (wanted === 'auto' && !fitsInside(abs(x1 - x0) - 2 * TEXTPAD, abs(y1 - y0) - 2 * TEXTPAD, width, height, isHorizontal))
            position = 'outside';
    }
    const constraintext = t.constraintext ?? 'both';
    const constrained = constraintext === 'both' || constraintext === position;
    const textangle = t.textangle ?? 'auto';
    const { targetX, targetY, scale, angle } = position === 'outside'
        ? placeOutside(box, width, height, isHorizontal, constrained, textangle)
        : placeInside(box, width, height, isHorizontal, constrained, textangle, t.insidetextanchor ?? 'end');
    if (!(scale > 0))
        return null;
    // `text-anchor: middle`: centered on x = 0
    const cy = height / 2 - ascent;
    return {
        i,
        position,
        lines,
        font: { family, size, color: at(t.textfont?.color, i) ?? (position === 'inside' ? contrast(barColor) : layoutFont.color) },
        x: targetX,
        y: targetY - scale * cy,
        scale,
        angle,
        cx: 0,
        cy,
    };
}
