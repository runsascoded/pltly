/**
 * Build Plotly traces for aggregated data.
 *
 * Reference: ~/c/awair/www/src/components/AwairChart.tsx (lines 617-974)
 */
function hexToFillColor(color, opacity) {
    if (!color.startsWith('#'))
        return color;
    const r = parseInt(color.slice(1, 3), 16);
    const g = parseInt(color.slice(3, 5), 16);
    const b = parseInt(color.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}
/**
 * Split parallel x/y arrays at null gaps into contiguous segments.
 * Returns array of { xs, ys } segments with no internal nulls.
 */
function splitAtNulls(xs, ys) {
    const segments = [];
    let curXs = [];
    let curYs = [];
    for (let i = 0; i < ys.length; i++) {
        if (ys[i] === null) {
            if (curXs.length > 0) {
                segments.push({ xs: curXs, ys: curYs });
                curXs = [];
                curYs = [];
            }
        }
        else {
            curXs.push(xs[i]);
            curYs.push(ys[i]);
        }
    }
    if (curXs.length > 0)
        segments.push({ xs: curXs, ys: curYs });
    return segments;
}
/**
 * Build Plotly traces for aggregated data.
 *
 * For each metric, returns traces in order:
 * 0. Header trace (invisible, for unified hover section label — if hoverHeader set)
 * 1. Stddev lower bound (hidden, for fill reference) — gap-split into segments
 * 2. Stddev upper bound (with fill to lower) — gap-split into segments
 * 3. Raw/aggregated line (thin when smoothing, normal otherwise)
 * 4. Smoothed line (thick, only when smoothing enabled)
 */
export function buildTraces(options) {
    const { data, smoothed, traces: traceConfigs, xAxisType = 'linear', rawOpacity = 0.5, rawLineWidth, smoothedLineWidth = 3, } = options;
    const hasSmoothing = smoothed && smoothed.length > 0;
    const defaultRawWidth = hasSmoothing ? 1 : 2;
    const actualRawWidth = rawLineWidth ?? defaultRawWidth;
    const result = [];
    for (const config of traceConfigs) {
        const { metric, name, color, showStddev = false, stddevOpacity = 0.3 } = config;
        const yaxis = config.yaxis ?? 'y';
        // Format x values based on axis type
        const formatX = (x) => xAxisType === 'date' ? new Date(x).toISOString() : x;
        // Extract data for this metric
        const xs = data.map(d => formatX(d.x));
        const ys = data.map(d => d.metrics[metric]?.mean ?? null);
        const stddevs = data.map(d => d.metrics[metric]?.stddev ?? 0);
        // Header trace for unified hover tooltip
        if (config.hoverHeader) {
            result.push({
                x: [xs[0]],
                y: [null],
                type: 'scatter',
                mode: 'lines',
                name: config.hoverHeader,
                showlegend: false,
                legendgroup: metric,
                hovertemplate: `<b>${config.hoverHeader}</b><extra></extra>`,
                line: { color: 'transparent', width: 0 },
                ...(yaxis === 'y2' ? { yaxis: 'y2' } : {}),
            });
        }
        // Stddev bands (if enabled) — split at nulls to prevent fill interpolation
        if (showStddev) {
            const lowerYs = ys.map((y, i) => y !== null ? y - stddevs[i] : null);
            const upperYs = ys.map((y, i) => y !== null ? y + stddevs[i] : null);
            const lowerSegs = splitAtNulls(xs, lowerYs);
            const upperSegs = splitAtNulls(xs, upperYs);
            const fillColor = hexToFillColor(color, stddevOpacity);
            // Emit paired segments (lower + upper fill)
            const segCount = Math.min(lowerSegs.length, upperSegs.length);
            for (let s = 0; s < segCount; s++) {
                result.push({
                    x: lowerSegs[s].xs,
                    y: lowerSegs[s].ys,
                    type: 'scatter',
                    mode: 'lines',
                    name: `${name} -σ`,
                    line: { color: 'transparent', width: 0 },
                    showlegend: false,
                    legendgroup: metric,
                    hoverinfo: 'skip',
                    ...(yaxis === 'y2' ? { yaxis: 'y2' } : {}),
                });
                result.push({
                    x: upperSegs[s].xs,
                    y: upperSegs[s].ys,
                    type: 'scatter',
                    mode: 'lines',
                    name: `${name} +σ`,
                    line: { color: 'transparent', width: 0 },
                    fill: 'tonexty',
                    fillcolor: fillColor,
                    showlegend: false,
                    legendgroup: metric,
                    hoverinfo: 'skip',
                    ...(yaxis === 'y2' ? { yaxis: 'y2' } : {}),
                });
            }
        }
        // Raw/aggregated line
        result.push({
            x: xs,
            y: ys,
            type: 'scatter',
            mode: 'lines',
            name: hasSmoothing ? `${name} (raw)` : name,
            line: {
                color,
                width: actualRawWidth,
            },
            showlegend: !hasSmoothing,
            legendgroup: metric,
            hovertemplate: `%{y:.4f}<extra>${name}</extra>`,
            ...(yaxis === 'y2' ? { yaxis: 'y2' } : {}),
        });
        // Smoothed line (if smoothing enabled)
        if (hasSmoothing && smoothed) {
            const smoothedXs = smoothed.map(d => formatX(d.original.x));
            const smoothedYs = smoothed.map(d => d.smoothed[metric]?.mean ?? null);
            result.push({
                x: smoothedXs,
                y: smoothedYs,
                type: 'scatter',
                mode: 'lines',
                name,
                line: {
                    color,
                    width: smoothedLineWidth,
                },
                showlegend: true,
                legendgroup: metric,
                hovertemplate: `%{y:.4f}<extra>${name} (smoothed)</extra>`,
                ...(yaxis === 'y2' ? { yaxis: 'y2' } : {}),
            });
        }
    }
    return result;
}
//# sourceMappingURL=traces.js.map