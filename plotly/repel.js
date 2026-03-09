function makeConverter(opts) {
    const { plotWidth, plotHeight, xRange, yRange, margin } = opts;
    const plotW = plotWidth - margin.l - margin.r;
    const plotH = plotHeight - margin.t - margin.b;
    const xScale = plotW / (xRange[1] - xRange[0]);
    const yScale = plotH / (yRange[1] - yRange[0]);
    return {
        dataToPx: (x, y) => ({
            px: margin.l + (x - xRange[0]) * xScale,
            py: margin.t + (yRange[1] - y) * yScale,
        }),
        pxToData: (px, py) => ({
            x: xRange[0] + (px - margin.l) / xScale,
            y: yRange[1] - (py - margin.t) / yScale,
        }),
    };
}
function pointKey(p) {
    return p.group ? `${p.group}:${p.x}` : `${p.x},${p.y}`;
}
function rectOverlapArea(a, b) {
    const ox = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
    const oy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
    return ox * oy;
}
/** Returns overlap score: >0 for actual overlap, plus a proximity penalty
 *  when the label is within `buffer` px of the circle edge. */
function rectCircleOverlap(r, c, buffer = 4) {
    const closestX = Math.max(r.x, Math.min(c.cx, r.x + r.w));
    const closestY = Math.max(r.y, Math.min(c.cy, r.y + r.h));
    const dx = closestX - c.cx;
    const dy = closestY - c.cy;
    const distSq = dx * dx + dy * dy;
    const dist = Math.sqrt(distSq);
    const bufferedR = c.r + buffer;
    if (dist < c.r) {
        // Actual overlap
        const penetration = c.r - dist;
        return penetration * Math.min(r.w, r.h) * 0.5;
    }
    if (dist < bufferedR) {
        // Proximity penalty (smooth falloff)
        const gap = dist - c.r;
        const proximity = 1 - gap / buffer; // 1 at edge, 0 at buffer distance
        return proximity * proximity * Math.min(r.w, r.h) * 0.2;
    }
    return 0;
}
const DEG = Math.PI / 180;
const NUM_CANDIDATES = 16;
function estimateTextSize(text, fontSize) {
    return {
        w: text.length * fontSize * 0.6,
        h: fontSize * 1.2,
    };
}
export function repelLabels(points, options) {
    const fontSize = options.fontSize ?? 11;
    const standoff = options.standoff ?? 4;
    const maxIter = options.maxIter ?? 200;
    const conv = makeConverter(options);
    const plotArea = {
        x: options.margin.l,
        y: options.margin.t,
        w: options.plotWidth - options.margin.l - options.margin.r,
        h: options.plotHeight - options.margin.t - options.margin.b,
    };
    // Convert points to pixel space
    const pxPoints = points.map((p, i) => {
        const { px, py } = conv.dataToPx(p.x, p.y);
        const textSize = estimateTextSize(p.text, fontSize);
        return {
            index: i,
            point: p,
            px, py,
            markerR: p.markerSize / 2,
            textW: textSize.w,
            textH: textSize.h,
            key: pointKey(p),
        };
    });
    // Circles for all markers (for overlap checks), including external obstacles
    const markerCircles = pxPoints.map(p => ({
        cx: p.px, cy: p.py, r: p.markerR,
    }));
    if (options.obstacles) {
        for (const obs of options.obstacles) {
            const { px, py } = conv.dataToPx(obs.x, obs.y);
            markerCircles.push({ cx: px, cy: py, r: obs.size / 2 });
        }
    }
    // Place pinned labels first
    const placedRects = [];
    const placements = new Array(points.length);
    const layoutOut = {};
    const placed = new Set();
    if (options.pinned) {
        for (const pp of pxPoints) {
            const offset = options.pinned[pp.key];
            if (!offset)
                continue;
            const pos = offsetToPixel(pp.px, pp.py, pp.markerR, offset);
            const rect = labelRect(pos.cx, pos.cy, pp.textW, pp.textH);
            placedRects.push(rect);
            const dataPos = conv.pxToData(pos.cx, pos.cy);
            placements[pp.index] = {
                index: pp.index, text: pp.point.text,
                px: pos.cx, py: pos.cy,
                x: dataPos.x, y: dataPos.y,
                offset, hasOverlap: false,
            };
            layoutOut[pp.key] = offset;
            placed.add(pp.index);
        }
    }
    // Sort remaining by marker size descending (place most important first)
    const remaining = pxPoints
        .filter(p => !placed.has(p.index))
        .sort((a, b) => b.markerR - a.markerR);
    for (const pp of remaining) {
        let bestScore = Infinity;
        let bestAngle = 0;
        let bestCx = pp.px;
        let bestCy = pp.py - pp.markerR - standoff - pp.textH / 2;
        for (let i = 0; i < NUM_CANDIDATES; i++) {
            const angle = (i * 360) / NUM_CANDIDATES;
            const rad = angle * DEG;
            const dist = pp.markerR + standoff + pp.textH / 2;
            const cx = pp.px + Math.cos(rad) * dist;
            const cy = pp.py - Math.sin(rad) * dist;
            const rect = labelRect(cx, cy, pp.textW, pp.textH);
            let score = 0;
            // Overlap with already-placed labels
            for (const pr of placedRects) {
                score += rectOverlapArea(rect, pr) * 10;
            }
            // Overlap with all marker circles (including obstacles)
            for (const mc of markerCircles) {
                score += rectCircleOverlap(rect, mc) * 8;
            }
            // Boundary penalty
            if (rect.x < plotArea.x)
                score += (plotArea.x - rect.x) * rect.h * 3;
            if (rect.y < plotArea.y)
                score += (plotArea.y - rect.y) * rect.w * 3;
            if (rect.x + rect.w > plotArea.x + plotArea.w)
                score += (rect.x + rect.w - plotArea.x - plotArea.w) * rect.h * 3;
            if (rect.y + rect.h > plotArea.y + plotArea.h)
                score += (rect.y + rect.h - plotArea.y - plotArea.h) * rect.w * 3;
            // Preference for top-center and right positions
            const prefAngle = angle % 360;
            if (prefAngle >= 45 && prefAngle <= 135)
                score -= 2; // top
            if (prefAngle >= 315 || prefAngle <= 45)
                score -= 1; // right
            if (score < bestScore) {
                bestScore = score;
                bestAngle = angle;
                bestCx = cx;
                bestCy = cy;
            }
        }
        // Optional force refinement
        let cx = bestCx;
        let cy = bestCy;
        if (bestScore > 0 && maxIter > 0) {
            for (let iter = 0; iter < maxIter; iter++) {
                let fx = 0, fy = 0;
                const rect = labelRect(cx, cy, pp.textW, pp.textH);
                let hasOverlap = false;
                for (const pr of placedRects) {
                    const overlap = rectOverlapArea(rect, pr);
                    if (overlap > 0) {
                        hasOverlap = true;
                        const dx = cx - (pr.x + pr.w / 2);
                        const dy = cy - (pr.y + pr.h / 2);
                        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
                        fx += (dx / dist) * overlap * 0.3;
                        fy += (dy / dist) * overlap * 0.3;
                    }
                }
                // Repel from marker circles (including obstacles)
                for (const mc of markerCircles) {
                    const overlap = rectCircleOverlap(rect, mc);
                    if (overlap > 0) {
                        hasOverlap = true;
                        const dx = cx - mc.cx;
                        const dy = cy - mc.cy;
                        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
                        fx += (dx / dist) * overlap * 0.5;
                        fy += (dy / dist) * overlap * 0.5;
                    }
                }
                // Boundary forces
                if (rect.x < plotArea.x)
                    fx += (plotArea.x - rect.x) * 0.5;
                if (rect.y < plotArea.y)
                    fy += (plotArea.y - rect.y) * 0.5;
                if (rect.x + rect.w > plotArea.x + plotArea.w)
                    fx -= (rect.x + rect.w - plotArea.x - plotArea.w) * 0.5;
                if (rect.y + rect.h > plotArea.y + plotArea.h)
                    fy -= (rect.y + rect.h - plotArea.y - plotArea.h) * 0.5;
                // Spring pull back toward best candidate
                const springDx = bestCx - cx;
                const springDy = bestCy - cy;
                fx += springDx * 0.02;
                fy += springDy * 0.02;
                if (!hasOverlap && Math.abs(fx) < 0.1 && Math.abs(fy) < 0.1)
                    break;
                cx += fx;
                cy += fy;
            }
        }
        const rect = labelRect(cx, cy, pp.textW, pp.textH);
        placedRects.push(rect);
        const dx = cx - pp.px;
        const dy = -(cy - pp.py); // flip y for angle convention (0=right, 90=up)
        const angle = ((Math.atan2(dy, dx) / DEG) + 360) % 360;
        const distance = Math.sqrt(dx * dx + (cy - pp.py) * (cy - pp.py)) - pp.markerR;
        const offset = { angle, distance: Math.max(0, distance) };
        const dataPos = conv.pxToData(cx, cy);
        let hasOverlap = false;
        for (let j = 0; j < placedRects.length - 1; j++) {
            if (rectOverlapArea(rect, placedRects[j]) > 0) {
                hasOverlap = true;
                break;
            }
        }
        placements[pp.index] = {
            index: pp.index, text: pp.point.text,
            px: cx, py: cy,
            x: dataPos.x, y: dataPos.y,
            offset, hasOverlap,
        };
        layoutOut[pp.key] = offset;
    }
    const annotations = buildAnnotations(points, placements, options);
    return { placements, annotations, layout: layoutOut };
}
/** Convert a RepelLayout + points directly to annotations (no solver) */
export function repelToAnnotations(points, layout, options) {
    const conv = makeConverter(options);
    const fontSize = 11;
    const standoff = 4;
    const placements = points.map((p, i) => {
        const key = pointKey(p);
        const offset = layout[key];
        const { px, py } = conv.dataToPx(p.x, p.y);
        if (!offset) {
            return {
                index: i, text: p.text, px, py,
                x: p.x, y: p.y,
                offset: { angle: 90, distance: standoff },
                hasOverlap: false,
            };
        }
        const markerR = p.markerSize / 2;
        const pos = offsetToPixel(px, py, markerR, offset);
        const dataPos = conv.pxToData(pos.cx, pos.cy);
        return {
            index: i, text: p.text,
            px: pos.cx, py: pos.cy,
            x: dataPos.x, y: dataPos.y,
            offset, hasOverlap: false,
        };
    });
    return buildAnnotations(points, placements, { ...options, fontSize });
}
function offsetToPixel(markerPx, markerPy, markerR, offset) {
    const rad = offset.angle * DEG;
    const dist = markerR + offset.distance;
    return {
        cx: markerPx + Math.cos(rad) * dist,
        cy: markerPy - Math.sin(rad) * dist,
    };
}
function labelRect(cx, cy, w, h) {
    return { x: cx - w / 2, y: cy - h / 2, w, h };
}
function buildAnnotations(points, placements, options) {
    const fontSize = options.fontSize ?? 11;
    const connectors = options.connectors;
    return placements.map((pl, i) => {
        const p = points[i];
        let fontColor;
        if (typeof options.textColor === 'string') {
            fontColor = options.textColor;
        }
        else if (options.textColor && p.group && options.textColor[p.group]) {
            fontColor = options.textColor[p.group];
        }
        const ann = {
            x: pl.x,
            y: pl.y,
            text: p.text,
            xref: 'x',
            yref: 'y',
            showarrow: false,
            font: {
                size: fontSize,
                ...(fontColor ? { color: fontColor } : {}),
            },
        };
        if (connectors) {
            ann.showarrow = true;
            ann.arrowhead = 0;
            ann.arrowsize = 1;
            ann.ax = p.x;
            ann.ay = p.y;
            ann.axref = 'x';
            ann.ayref = 'y';
            if (typeof connectors === 'object') {
                if (connectors.color)
                    ann.arrowcolor = connectors.color;
                if (connectors.width)
                    ann.arrowwidth = connectors.width;
            }
        }
        return ann;
    });
}
//# sourceMappingURL=repel.js.map