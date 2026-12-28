/**
 * Pies and donuts, laid out in a box: wedges, a label inside each wedge it fits in (else outside it, on a leader),
 * and a legend. Our own design, not a port of plotly's `pie`: labels that won't fit (inside, or outside without
 * overlapping) are left out, the smallest wedges' first, and the legend and the active wedge's details still name
 * them. Pure: `PieChart` draws the result, in a browser or in Node (`fontMeasureText`).
 */
import { DEFAULT_COLORWAY } from '../core/colorway.js';
import { fmtNum, fmtPct } from '../core/fmt.js';
import { defaultMeasureText } from '../core/measure.js';
const { abs, atan2, ceil, cos, hypot, max, min, PI, round, sin, sqrt } = Math;
const TAU = 2 * PI;
const FULL = TAU - 1e-9;
/** `PieChart`'s default font (plotly's). */
export const PIE_FONT = { family: '"Open Sans", verdana, arial, sans-serif', size: 12 };
/** The slices with positive values, as wedges around the circle. */
export function pieWedges(slices, { sort = true, rotation = 0, direction = 'clockwise', colors = DEFAULT_COLORWAY } = {}) {
    const kept = slices.flatMap((s, index) => isFinite(s.value) && s.value > 0 ? [{ s, index }] : []);
    const total = kept.reduce((t, { s }) => t + s.value, 0);
    if (sort)
        kept.sort((a, b) => b.s.value - a.s.value);
    const cw = direction === 'clockwise';
    let a = rotation * PI / 180;
    return kept.map(({ s, index }) => {
        const span = s.value / total * TAU;
        const [a0, a1] = cw ? [a, a + span] : [a - span, a];
        a = cw ? a1 : a0;
        return { index, label: s.label, value: s.value, frac: s.value / total, color: s.color ?? colors[index % colors.length], a0, a1 };
    });
}
/** The point at radius `r` and clock angle `a`, from the center. */
export function polar(r, a) {
    return [r * sin(a), -r * cos(a)];
}
/** Rounded to 2 decimals, for compact paths. */
const f = (v) => String(round(v * 100) / 100 || 0);
/** A wedge's outline, centered on the origin: a slice of a pie (`r0` 0) or a donut. A wedge all the way round is a
 *  disc, or a ring. */
export function wedgePath(r0, r, a0, a1) {
    if (a1 - a0 >= FULL) {
        const ring = (r, sweep) => `M0,${f(-r)}A${f(r)},${f(r)} 0 1 ${sweep} 0,${f(r)}A${f(r)},${f(r)} 0 1 ${sweep} 0,${f(-r)}Z`;
        return r0 > 0 ? ring(r, 1) + ring(r0, 0) : ring(r, 1);
    }
    const large = a1 - a0 > PI ? 1 : 0;
    const [x0, y0] = polar(r, a0);
    const [x1, y1] = polar(r, a1);
    const outer = `A${f(r)},${f(r)} 0 ${large} 1 ${f(x1)},${f(y1)}`;
    if (r0 <= 0)
        return `M0,0L${f(x0)},${f(y0)}${outer}Z`;
    const [u1, v1] = polar(r0, a1);
    const [u0, v0] = polar(r0, a0);
    return `M${f(x0)},${f(y0)}${outer}L${f(u1)},${f(v1)}A${f(r0)},${f(r0)} 0 ${large} 0 ${f(u0)},${f(v0)}Z`;
}
/** How much of the largest pie's radius to draw one with `total` at, so pies' areas compare as their totals do. */
export function areaScale(total, maxTotal) {
    return maxTotal > 0 ? sqrt(max(0, total) / maxTotal) : 0;
}
/** Leader: out from the edge, then across to the text's column. */
const LEADER_OUT = 10;
const LEADER_ACROSS = 12;
const TEXT_GAP = 3;
/** Between stacked outside labels, and inside a wedge's edges. */
const LABEL_GAP = 2;
const INSIDE_PAD = 3;
export const LINE_HEIGHT = 1.2;
const LEGEND_GAP = 16;
const LEGEND_ROW = 1.6;
export const SWATCH = 10;
const SWATCH_GAP = 6;
const COL_GAP = 12;
/** The smallest radius, as a fraction of the box's smaller side, to make room for outside labels. */
const MIN_R = 0.25;
/** Distance from (`px`, `py`) to the box `x0`..`x1` × `y0`..`y1` (0 inside it). */
const pointBoxDist = (px, py, x0, x1, y0, y1) => hypot(max(x0 - px, 0, px - x1), max(y0 - py, 0, py - y1));
/** Whether the segment from the origin to (`bx`, `by`) crosses the box `x0`..`x1` × `y0`..`y1` (Liang–Barsky). */
function segHitsBox(bx, by, x0, x1, y0, y1) {
    let [t0, t1] = [0, 1];
    for (const [p, q] of [[-bx, -x0], [bx, x1], [-by, -y0], [by, y1]]) {
        if (p === 0) {
            if (q < 0)
                return false;
            continue;
        }
        const t = q / p;
        if (p < 0)
            t0 = max(t0, t);
        else
            t1 = min(t1, t);
    }
    return t0 <= t1;
}
/** Distance from the segment from the origin to (`bx`, `by`) to the box `x0`..`x1` × `y0`..`y1` (0 where they meet). */
function segBoxDist(bx, by, x0, x1, y0, y1) {
    if (segHitsBox(bx, by, x0, x1, y0, y1))
        return 0;
    const toSeg = (px, py) => {
        const t = min(max((px * bx + py * by) / (bx * bx + by * by), 0), 1);
        return hypot(px - t * bx, py - t * by);
    };
    return min(pointBoxDist(0, 0, x0, x1, y0, y1), pointBoxDist(bx, by, x0, x1, y0, y1), toSeg(x0, y0), toSeg(x1, y0), toSeg(x0, y1), toSeg(x1, y1));
}
/** How far a box `hw` × `hh` either side of (`x`, `y`), on wedge `w`'s bisector, keeps clear of the wedge's rim, its
 *  hole and its sides (0 where it touches one, negative past the rim). */
function clearance(w, r0, r, x, y, hw, hh) {
    const [x0, x1, y0, y1] = [x - hw, x + hw, y - hh, y + hh];
    let c = r - max(hypot(x0, y0), hypot(x1, y0), hypot(x0, y1), hypot(x1, y1));
    if (r0 > 0)
        c = min(c, pointBoxDist(0, 0, x0, x1, y0, y1) - r0);
    for (const a of [w.a0, w.a1])
        c = min(c, segBoxDist(...polar(r, a), x0, x1, y0, y1));
    return c;
}
const SAMPLES = 64;
/** Where in wedge `w` its text sits: the point on the wedge's bisector where the text's box is farthest from all its
 *  edges (its visual center, for that box), if that's `INSIDE_PAD` clear; none if the text fits nowhere. */
function insideSpot(w, r0, r, t) {
    if (w.a1 - w.a0 >= FULL)
        return r0 > 0 ? polar((r0 + r) / 2, w.a0 + PI) : [0, 0];
    const mid = (w.a0 + w.a1) / 2;
    const at = (d) => clearance(w, r0, r, ...polar(d, mid), t.width / 2, t.height / 2);
    // Sampled, then refined around the best sample, where clearance rises (away from the hole and sides) then falls
    // (toward the rim)
    const step = (r - r0) / SAMPLES;
    let best = r0;
    for (let i = 1; i <= SAMPLES; i++)
        if (at(r0 + i * step) > at(best))
            best = r0 + i * step;
    let [lo, hi] = [max(r0, best - step), min(r, best + step)];
    for (let i = 0; i < 60; i++) {
        const [m1, m2] = [lo + (hi - lo) / 3, hi - (hi - lo) / 3];
        if (at(m1) < at(m2))
            lo = m1;
        else
            hi = m2;
    }
    const d = (lo + hi) / 2;
    return at(d) >= INSIDE_PAD ? polar(d, mid) : null;
}
/** Centers for blocks of heights `hs` wanting centers `ys` (ascending), kept in order, `LABEL_GAP` apart, within
 *  `top`..`bottom`, moving as little as they can; `null` if they don't fit. */
function spread(ys, hs, top, bottom) {
    const n = ys.length;
    const out = ys.slice();
    for (let i = 0; i < n; i++) {
        out[i] = max(out[i], i ? out[i - 1] + (hs[i - 1] + hs[i]) / 2 + LABEL_GAP : top + hs[0] / 2);
    }
    for (let i = n - 1; i >= 0; i--) {
        out[i] = min(out[i], i < n - 1 ? out[i + 1] - (hs[i] + hs[i + 1]) / 2 - LABEL_GAP : bottom - hs[i] / 2);
    }
    return n && out[0] - hs[0] / 2 < top - 1e-6 ? null : out;
}
/** Lays out a pie (and its labels and legend) in a `width` × `height` box. */
/** A wedge's label outside it, by default: its name and percent on a line, or just its percent with a legend. */
const defaultOutsideText = (legend) => legend ? (w) => [fmtPct(w.frac)] : (w) => [`${w.label} ${fmtPct(w.frac)}`];
/** Room for labels above and below a pie with a `radius`, if any may go outside: the same whatever its data, so pies
 *  with the same `radius` line up. */
const labelRoom = (position, lineHeight) => position === 'auto' || position === 'outside' ? LEADER_OUT + lineHeight : 0;
export function pieLayout(slices, opts) {
    const { width, font, measure, hole = 0, labels: position = 'auto', legend: legendAt = 'none', scale = 1, padding = 8, radius } = opts;
    const { rotation = 'auto' } = opts;
    if (opts.height === undefined && radius === undefined)
        throw new Error('pltly/pie: `pieLayout` needs a `height` or a `radius`');
    let wedges = pieWedges(slices, { ...opts, rotation: rotation === 'auto' ? 0 : rotation });
    const total = wedges.reduce((t, w) => t + w.value, 0);
    const lineHeight = font.size * LINE_HEIGHT;
    const textOf = (lines) => ({ lines, width: max(0, ...lines.map(l => measure(l, font).width)), height: lines.length * lineHeight });
    const pct = (w) => fmtPct(w.frac);
    // With a `radius`, the pie's room: at the top, its height fixed by the radius
    const pieRoom = radius === undefined ? 0 : 2 * (radius + labelRoom(position, lineHeight));
    // The legend takes the right or the bottom of the box (with a `radius`: beside the pie's room, or under it).
    let legend = null;
    let box = radius === undefined ? { x: 0, y: 0, width, height: opts.height } : { x: 0, y: 0, width, height: pieRoom + 2 * padding };
    if (legendAt !== 'none' && wedges.length) {
        const legendValue = opts.legendValue ?? (w => fmtNum(w.value));
        const rows = wedges.map(w => ({ label: measure(w.label, font).width, value: legendValue(w), pct: pct(w) }));
        const labelW = max(...rows.map(r => r.label));
        const valueW = max(...rows.map(r => measure(r.value, font).width));
        const pctW = max(...rows.map(r => measure(r.pct, font).width));
        const rowHeight = ceil(font.size * LEGEND_ROW);
        const lw = SWATCH + SWATCH_GAP + labelW + COL_GAP + valueW + COL_GAP + pctW;
        const lh = rows.length * rowHeight;
        let x, y;
        if (radius === undefined) {
            const height = opts.height;
            const right = legendAt === 'right' || (legendAt === 'auto' && min(width - lw - LEGEND_GAP, height) >= min(width, height - lh - LEGEND_GAP));
            [x, y] = right ? [width - padding - lw, max(padding, (height - lh) / 2)] : [max(padding, (width - lw) / 2), height - padding - lh];
            box = right ? { x: 0, y: 0, width: x - LEGEND_GAP + padding, height } : { x: 0, y: 0, width, height: y - LEGEND_GAP + padding };
        }
        else {
            const right = legendAt === 'right' || (legendAt === 'auto' && width - 2 * padding - LEGEND_GAP - lw >= 2 * radius);
            [x, y] = right ? [width - padding - lw, max(padding, padding + (pieRoom - lh) / 2)] : [max(padding, (width - lw) / 2), padding + pieRoom + LEGEND_GAP];
            if (right)
                box = { ...box, width: x - LEGEND_GAP + padding };
        }
        const swatch = x;
        const label = swatch + SWATCH + SWATCH_GAP;
        const value = label + labelW + COL_GAP + valueW;
        legend = {
            x, y, width: lw, height: lh, rowHeight, swatch, label, value, pct: value + COL_GAP + pctW,
            rows: rows.map((r, i) => ({ wedge: i, y: y + (i + 0.5) * rowHeight, value: r.value, pct: r.pct })),
        };
    }
    const height = opts.height ?? max(box.height, legend ? legend.y + legend.height + padding : 0);
    const insideText = opts.insideText ?? (w => [pct(w)]);
    const outsideText = opts.outsideText ?? defaultOutsideText(!!legend);
    const inside = wedges.map(w => textOf(insideText(w)));
    const outside = wedges.map(w => textOf(outsideText(w)));
    const rMax = min(box.width, box.height) / 2 - padding;
    const rMin = MIN_R * min(box.width, box.height);
    // Which labels go outside depends on the radius, which depends on how wide the outside labels are: settle both.
    const sideOf = (w) => sin((w.a0 + w.a1) / 2) >= 0 ? 1 : -1;
    // (Whether a label fits inside is up to the radius it's drawn at.)
    const settle = (wedges) => {
        let r = radius ?? rMax;
        let out = [];
        for (let pass = 0; pass < 4; pass++) {
            const drawn = r * scale;
            const next = wedges.map((w, i) => position === 'outside' || (position === 'auto' && !insideSpot(w, drawn * hole, drawn, inside[i])));
            if (pass && next.every((o, i) => o === out[i]))
                break;
            out = next;
            if (radius !== undefined)
                break;
            const across = (side) => {
                const ws = wedges.flatMap((w, i) => out[i] && position !== 'none' && sideOf(w) === side ? [outside[i].width] : []);
                return ws.length ? LEADER_OUT + LEADER_ACROSS + TEXT_GAP + max(...ws) : 0;
            };
            const [left, right] = [across(-1), across(1)];
            const tall = out.some(o => o) && position !== 'none' ? LEADER_OUT + lineHeight : 0;
            r = max(rMin, min(rMax, (box.width - 2 * padding - left - right) / 2, box.height / 2 - padding - tall));
            if (position !== 'auto')
                break;
        }
        return { r, out };
    };
    let { r, out } = settle(wedges);
    if (rotation === 'auto' && position !== 'none' && out.some(o => o)) {
        // The outside wedges' mean direction, turned to 3 o'clock
        const mids = wedges.flatMap((w, i) => out[i] ? [midAngle(w)] : []);
        const [sy, sx] = [mids.reduce((t, a) => t + sin(a), 0), mids.reduce((t, a) => t + cos(a), 0)];
        // (none if they point every way at once, as two opposite wedges do)
        if (hypot(sx, sy) > 1e-6 * mids.length) {
            wedges = pieWedges(slices, { ...opts, rotation: (PI / 2 - atan2(sy, sx)) * 180 / PI });
            ({ r, out } = settle(wedges));
        }
    }
    r *= scale;
    const r0 = r * hole;
    // The pie's center: in the middle of the room its labels leave.
    const leftW = position === 'none' ? 0 : max(0, ...wedges.flatMap((w, i) => out[i] && sideOf(w) < 0 ? [LEADER_OUT + LEADER_ACROSS + TEXT_GAP + outside[i].width] : []));
    const rightW = position === 'none' ? 0 : max(0, ...wedges.flatMap((w, i) => out[i] && sideOf(w) > 0 ? [LEADER_OUT + LEADER_ACROSS + TEXT_GAP + outside[i].width] : []));
    const slack = max(0, box.width - 2 * padding - leftW - 2 * r - rightW);
    const cx = box.x + padding + slack / 2 + leftW + r;
    const cy = box.y + box.height / 2;
    // How far outside labels may spread: the box, or the pie's own room
    const [top, bottom] = radius === undefined ? [padding, height - padding] : [padding, padding + pieRoom];
    const labels = [];
    if (position !== 'none') {
        wedges.forEach((w, i) => {
            if (out[i])
                return;
            const spot = insideSpot(w, r0, r, inside[i]);
            if (spot)
                labels.push({ wedge: i, ...inside[i], inside: true, x: spot[0], y: spot[1], anchor: 'middle' });
        });
        // Outside labels, a column each side, spread so they don't overlap, dropping the smallest wedges' until they fit
        for (const side of [-1, 1]) {
            let kept = wedges.flatMap((w, i) => out[i] && sideOf(w) === side ? [i] : []);
            const col = side * (r + LEADER_OUT + LEADER_ACROSS);
            const room = side > 0 ? box.x + box.width - padding - (cx + col + TEXT_GAP) : cx + col - TEXT_GAP - padding;
            kept = kept.filter(i => outside[i].width <= room);
            const elbow = (i) => polar(r + LEADER_OUT, (wedges[i].a0 + wedges[i].a1) / 2);
            for (;;) {
                kept.sort((a, b) => elbow(a)[1] - elbow(b)[1]);
                const ys = spread(kept.map(i => elbow(i)[1]), kept.map(i => outside[i].height), top - cy, bottom - cy);
                if (ys) {
                    kept.forEach((i, k) => {
                        const w = wedges[i];
                        const mid = (w.a0 + w.a1) / 2;
                        const [ex, ey] = elbow(i);
                        labels.push({
                            wedge: i, ...outside[i], inside: false, x: col + side * TEXT_GAP, y: ys[k], anchor: side > 0 ? 'start' : 'end',
                            leader: [polar(r, mid), [ex, ey], [col, ys[k]]],
                        });
                    });
                    break;
                }
                const smallest = kept.reduce((a, b) => wedges[b].value < wedges[a].value ? b : a);
                kept = kept.filter(i => i !== smallest);
            }
        }
        labels.sort((a, b) => a.wedge - b.wedge);
    }
    return { width, height, cx, cy, r, r0, total, wedges, labels, legend, font, lineHeight };
}
/** A wedge's middle angle. */
export const midAngle = (w) => (w.a0 + w.a1) / 2;
/** A tip's padding, px: across, and above and below its text. */
export const TIP_PAD = [6, 4];
/** Between the (pulled out) wedge's rim and its tip. */
const TIP_GAP = 4;
/** Where a wedge's tip goes (its details, for a pie with nowhere else to show them: no hole, no legend). For a wedge
 *  labeled outside, in its label's place, at the end of its leader (the tip says what the label did, and more);
 *  else just past its rim, out along its bisector. Moved back inside the layout where it would cross an edge.
 *  `pull`: how far the active wedge (and its label) pulls out. */
export function pieTip(L, wedge, lines, { measure, pull = 0 }) {
    const bold = { ...L.font, weight: 'bold' };
    const width = max(0, ...lines.map((l, i) => measure(l, i ? L.font : bold).width)) + 2 * TIP_PAD[0];
    const height = lines.length * L.lineHeight + 2 * TIP_PAD[1];
    const a = midAngle(L.wedges[wedge]);
    const label = L.labels.find(l => l.wedge === wedge && !l.inside);
    let x, y;
    if (label) {
        const [px, py] = polar(pull, a);
        x = L.cx + px + label.x + (label.anchor === 'end' ? TIP_PAD[0] - width : -TIP_PAD[0]);
        y = L.cy + py + label.y - height / 2;
    }
    else {
        const [ux, uy] = polar(1, a);
        const [ax, ay] = polar(L.r + pull + TIP_GAP, a);
        // Out along the bisector until the box's nearest edge meets that point
        const t = min(abs(ux) > 1e-9 ? width / 2 / abs(ux) : Infinity, abs(uy) > 1e-9 ? height / 2 / abs(uy) : Infinity);
        x = L.cx + ax + ux * t - width / 2;
        y = L.cy + ay + uy * t - height / 2;
    }
    return { x: max(0, min(L.width - width, x)), y: max(0, min(L.height - height, y)), width, height, lines };
}
/** The largest `radius` at which each of `pies`, drawn at its `scale`, fits a `width` × `height` box with its labels
 *  (its legend goes beside or below that box, outside it): pies laid out with it, and `areaScale`, compare by area and
 *  line up by center. Its options are `PieChart`'s: `font` defaults to plotly's family at 12px, `measureText` to a
 *  canvas's. */
export function fitRadius(pies, opts) {
    const { legend = 'none', labels = 'auto', padding = 8 } = opts;
    const font = { ...PIE_FONT, ...opts.font };
    const measure = opts.measureText ?? defaultMeasureText();
    const outsideText = opts.outsideText ?? defaultOutsideText(legend !== 'none');
    const fits = pies.flatMap(({ slices, scale = 1 }) => scale > 0
        ? [pieLayout(slices, { ...opts, font, measure, outsideText, legend: 'none', scale }).r / scale]
        : []);
    return min(...fits, opts.height / 2 - padding - labelRoom(labels, font.size * LINE_HEIGHT));
}
