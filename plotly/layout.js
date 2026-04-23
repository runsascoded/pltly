/**
 * Plotly layout helpers.
 *
 * Reference: ~/c/awair/www/src/components/AwairChart.tsx
 */
/**
 * Generate responsive tick configuration for Plotly layout.
 */
export function getResponsiveTicks(options) {
    const { width, range, type, pxPerTick = 80 } = options;
    const targetTicks = Math.max(2, Math.floor(width / pxPerTick));
    const dataRange = range[1] - range[0];
    const idealDtick = dataRange / targetTicks;
    if (type === 'date') {
        // Time-based ticks
        const hour = 3600000;
        const day = 86400000;
        if (idealDtick < hour) {
            return { dtick: hour, tickformat: '%H:%M' };
        }
        else if (idealDtick < 2 * hour) {
            return { dtick: 2 * hour, tickformat: '%H:%M' };
        }
        else if (idealDtick < 6 * hour) {
            return { dtick: 6 * hour, tickformat: '%H:%M' };
        }
        else if (idealDtick < 12 * hour) {
            return { dtick: 12 * hour, tickformat: '%m/%d %H:%M' };
        }
        else {
            return { dtick: day, tickformat: '%m/%d' };
        }
    }
    else {
        // Linear ticks - use nice round numbers
        const magnitude = Math.pow(10, Math.floor(Math.log10(idealDtick)));
        const normalized = idealDtick / magnitude;
        let dtick;
        if (normalized < 1.5) {
            dtick = magnitude;
        }
        else if (normalized < 3) {
            dtick = 2 * magnitude;
        }
        else if (normalized < 7) {
            dtick = 5 * magnitude;
        }
        else {
            dtick = 10 * magnitude;
        }
        return { dtick };
    }
}
/**
 * Create layout with sensible defaults for aggregated data.
 */
export function createLayout(options = {}) {
    const { title, xAxisType = 'linear', xAxisTitle = xAxisType === 'date' ? 'Time' : 'Step', yAxisTitle, yAxisType = 'linear', yAxis2Title, yAxis2Type = 'linear', yAxis2Side = 'right', showLegend = true, theme = 'light', margin = {}, } = options;
    const isDark = theme === 'dark';
    const bgColor = isDark ? '#1a1a2e' : '#ffffff';
    const gridColor = isDark ? '#3a3a5a' : '#e9ecef';
    const fontColor = isDark ? '#e4e4e4' : '#212529';
    return {
        title: title ? { text: title } : undefined,
        paper_bgcolor: bgColor,
        plot_bgcolor: bgColor,
        font: { color: fontColor },
        margin: {
            t: margin.t ?? (title ? 40 : 10),
            r: margin.r ?? 10,
            b: margin.b ?? 40,
            l: margin.l ?? 50,
        },
        showlegend: showLegend,
        legend: {
            orientation: 'h',
            y: -0.15,
        },
        hovermode: 'x unified',
        dragmode: 'pan',
        xaxis: {
            type: xAxisType,
            title: { text: xAxisTitle },
            gridcolor: gridColor,
            linecolor: gridColor,
            zerolinecolor: gridColor,
            showspikes: true,
            spikemode: 'across',
            spikethickness: 1,
        },
        yaxis: {
            type: yAxisType,
            title: { text: yAxisTitle },
            gridcolor: gridColor,
            linecolor: gridColor,
            zerolinecolor: gridColor,
            fixedrange: true,
        },
        ...(yAxis2Title ? {
            yaxis2: {
                type: yAxis2Type,
                title: { text: yAxis2Title },
                overlaying: 'y',
                side: yAxis2Side,
                gridcolor: gridColor,
                linecolor: gridColor,
                zerolinecolor: gridColor,
                fixedrange: true,
            },
        } : {}),
    };
}
