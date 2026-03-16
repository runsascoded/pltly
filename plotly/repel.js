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
/** Minimum distance from a point to a line segment */
function pointToSegmentDist(px, py, seg) {
    const dx = seg.x1 - seg.x0;
    const dy = seg.y1 - seg.y0;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0)
        return Math.sqrt((px - seg.x0) ** 2 + (py - seg.y0) ** 2);
    const t = Math.max(0, Math.min(1, ((px - seg.x0) * dx + (py - seg.y0) * dy) / lenSq));
    const projX = seg.x0 + t * dx;
    const projY = seg.y0 + t * dy;
    return Math.sqrt((px - projX) ** 2 + (py - projY) ** 2);
}
/** Minimum distance from a rect to a line segment */
function rectToSegmentDist(r, seg) {
    // Check all 4 corners against the segment
    let minDist = Infinity;
    const corners = [
        [r.x, r.y], [r.x + r.w, r.y],
        [r.x, r.y + r.h], [r.x + r.w, r.y + r.h],
    ];
    for (const [cx, cy] of corners) {
        minDist = Math.min(minDist, pointToSegmentDist(cx, cy, seg));
    }
    // Also check segment endpoints against the rect (closest point on rect boundary)
    for (const [sx, sy] of [[seg.x0, seg.y0], [seg.x1, seg.y1]]) {
        const closestX = Math.max(r.x, Math.min(sx, r.x + r.w));
        const closestY = Math.max(r.y, Math.min(sy, r.y + r.h));
        minDist = Math.min(minDist, Math.sqrt((sx - closestX) ** 2 + (sy - closestY) ** 2));
    }
    // Check if segment intersects the rect (distance = 0)
    // Test segment against each rect edge
    const edges = [
        [r.x, r.y, r.x + r.w, r.y],
        [r.x + r.w, r.y, r.x + r.w, r.y + r.h],
        [r.x + r.w, r.y + r.h, r.x, r.y + r.h],
        [r.x, r.y + r.h, r.x, r.y],
    ];
    for (const [ex0, ey0, ex1, ey1] of edges) {
        if (segmentsIntersect(seg.x0, seg.y0, seg.x1, seg.y1, ex0, ey0, ex1, ey1))
            return 0;
    }
    return minDist;
}
function segmentsIntersect(ax0, ay0, ax1, ay1, bx0, by0, bx1, by1) {
    const d1 = cross(bx0, by0, bx1, by1, ax0, ay0);
    const d2 = cross(bx0, by0, bx1, by1, ax1, ay1);
    const d3 = cross(ax0, ay0, ax1, ay1, bx0, by0);
    const d4 = cross(ax0, ay0, ax1, ay1, bx1, by1);
    if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) &&
        ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0)))
        return true;
    return false;
}
function cross(ax, ay, bx, by, cx, cy) {
    return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}
/** Overlap score for a rect near a line segment, with buffer zone */
function rectLineOverlap(r, seg, buffer) {
    const dist = rectToSegmentDist(r, seg);
    if (dist === 0) {
        // Actual intersection — strong penalty
        return Math.min(r.w, r.h) * 0.5;
    }
    if (dist < buffer) {
        const proximity = 1 - dist / buffer;
        return proximity * proximity * Math.min(r.w, r.h) * 0.2;
    }
    return 0;
}
/** Overlap score for two rects with a buffer zone */
function rectRectBufferedOverlap(a, b, buffer) {
    const overlap = rectOverlapArea(a, b);
    if (overlap > 0)
        return overlap;
    // Check proximity within buffer
    const gapX = Math.max(0, Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w));
    const gapY = Math.max(0, Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h));
    const gap = Math.sqrt(gapX * gapX + gapY * gapY);
    if (gap < buffer) {
        const proximity = 1 - gap / buffer;
        return proximity * proximity * Math.min(a.w, a.h) * 0.2;
    }
    return 0;
}
const DEG = Math.PI / 180;
const DEFAULT_NUM_CANDIDATES = 16;
const DEFAULT_DISTANCE_FACTORS = [1, 1.8, 2.8];
const DEFAULT_DISTANCE_PENALTY = 15;
function estimateTextSize(text, fontSize) {
    const lines = text.split(/\n|<br\s*\/?>/);
    const maxLineLen = Math.max(...lines.map(l => l.replace(/<[^>]*>/g, '').length));
    return {
        w: maxLineLen * fontSize * 0.6,
        h: lines.length * fontSize * 1.4,
    };
}
export function repelLabels(points, options) {
    const fontSize = options.fontSize ?? 11;
    const standoff = options.standoff ?? 4;
    const maxIter = options.maxIter ?? 200;
    const numCandidates = options.numCandidates ?? DEFAULT_NUM_CANDIDATES;
    const distanceFactors = options.distanceFactors ?? DEFAULT_DISTANCE_FACTORS;
    const distancePenalty = options.distancePenalty ?? DEFAULT_DISTANCE_PENALTY;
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
    // Line segment obstacles in pixel space
    const lineSegs = [];
    if (options.lineObstacles) {
        for (const lo of options.lineObstacles) {
            const p0 = conv.dataToPx(lo.x0, lo.y0);
            const p1 = conv.dataToPx(lo.x1, lo.y1);
            lineSegs.push({ seg: { x0: p0.px, y0: p0.py, x1: p1.px, y1: p1.py }, buffer: lo.buffer ?? 4 });
        }
    }
    // Rectangle obstacles in pixel space
    const rectObs = [];
    if (options.rectObstacles) {
        for (const ro of options.rectObstacles) {
            const topLeft = conv.dataToPx(ro.x, ro.y + ro.height);
            const bottomRight = conv.dataToPx(ro.x + ro.width, ro.y);
            rectObs.push({
                rect: { x: topLeft.px, y: topLeft.py, w: bottomRight.px - topLeft.px, h: bottomRight.py - topLeft.py },
                buffer: ro.buffer ?? 4,
            });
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
        for (let i = 0; i < numCandidates; i++) {
            const angle = (i * 360) / numCandidates;
            const rad = angle * DEG;
            const baseDist = pp.markerR + standoff + pp.textH / 2;
            for (const factor of distanceFactors) {
                const dist = baseDist * factor;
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
                // Overlap with line segment obstacles
                for (const ls of lineSegs) {
                    score += rectLineOverlap(rect, ls.seg, ls.buffer) * 8;
                }
                // Penalty for connector crossing line obstacles
                if (options.connectors) {
                    for (const ls of lineSegs) {
                        if (segmentsIntersect(pp.px, pp.py, cx, cy, ls.seg.x0, ls.seg.y0, ls.seg.x1, ls.seg.y1))
                            score += 50;
                    }
                }
                // Overlap with rectangle obstacles
                for (const ro of rectObs) {
                    score += rectRectBufferedOverlap(rect, ro.rect, ro.buffer) * 10;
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
                // Prefer closer placements (penalize outer distance rings)
                score += (factor - 1) * distancePenalty;
                if (score < bestScore) {
                    bestScore = score;
                    bestAngle = angle;
                    bestCx = cx;
                    bestCy = cy;
                }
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
                // Repel from line segment obstacles
                for (const ls of lineSegs) {
                    const overlap = rectLineOverlap(rect, ls.seg, ls.buffer);
                    if (overlap > 0) {
                        hasOverlap = true;
                        // Push away from line midpoint
                        const midX = (ls.seg.x0 + ls.seg.x1) / 2;
                        const midY = (ls.seg.y0 + ls.seg.y1) / 2;
                        const dx = cx - midX;
                        const dy = cy - midY;
                        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
                        fx += (dx / dist) * overlap * 0.5;
                        fy += (dy / dist) * overlap * 0.5;
                    }
                }
                // Repel from rectangle obstacles
                for (const ro of rectObs) {
                    const overlap = rectRectBufferedOverlap(rect, ro.rect, ro.buffer);
                    if (overlap > 0) {
                        hasOverlap = true;
                        const dx = cx - (ro.rect.x + ro.rect.w / 2);
                        const dy = cy - (ro.rect.y + ro.rect.h / 2);
                        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
                        fx += (dx / dist) * overlap * 0.3;
                        fy += (dy / dist) * overlap * 0.3;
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
                // Gentle anchor toward marker (linear, only when far from base distance)
                const anchorDx = pp.px - cx;
                const anchorDy = pp.py - cy;
                const anchorDist = Math.sqrt(anchorDx * anchorDx + anchorDy * anchorDy);
                const baseDist = pp.markerR + standoff + pp.textH / 2;
                if (anchorDist > baseDist * 1.5) {
                    fx += anchorDx * 0.02;
                    fy += anchorDy * 0.02;
                }
                // Spring pull back toward best candidate (weaker when overlapping)
                const springK = hasOverlap ? 0.005 : 0.02;
                const springDx = bestCx - cx;
                const springDy = bestCy - cy;
                fx += springDx * springK;
                fy += springDy * springK;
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
        let ann;
        if (connectors) {
            // With arrow: x/y = arrowhead (data point), ax/ay = text position
            ann = {
                x: p.x,
                y: p.y,
                ax: pl.x,
                ay: pl.y,
                xref: 'x',
                yref: 'y',
                axref: 'x',
                ayref: 'y',
                text: p.text,
                showarrow: true,
                arrowhead: 0,
                arrowsize: 1,
                standoff: 4,
                xanchor: 'center',
                yanchor: 'middle',
                font: {
                    size: fontSize,
                    ...(fontColor ? { color: fontColor } : {}),
                },
            };
            if (typeof connectors === 'object') {
                if (connectors.color)
                    ann.arrowcolor = connectors.color;
                if (connectors.width)
                    ann.arrowwidth = connectors.width;
            }
        }
        else {
            // No arrow: x/y = text position
            ann = {
                x: pl.x,
                y: pl.y,
                text: p.text,
                xref: 'x',
                yref: 'y',
                showarrow: false,
                xanchor: 'center',
                yanchor: 'middle',
                font: {
                    size: fontSize,
                    ...(fontColor ? { color: fontColor } : {}),
                },
            };
        }
        return ann;
    });
}
//# sourceMappingURL=repel.js.map