export class UnsupportedFeatureError extends Error {
    constructor(attribute, detail) {
        super(`${attribute}${detail ? ` (${detail})` : ''}`);
        this.attribute = attribute;
        this.name = 'UnsupportedFeatureError';
    }
}
const IGNORED = 'ignored';
const isNumber = (v) => typeof v === 'number' && isFinite(v);
const isNonNegNumber = (v) => isNumber(v) && v >= 0;
const isString = (v) => typeof v === 'string';
const isScalar = (v) => v === null || v === undefined || typeof v === 'number' || typeof v === 'string';
const isDataArray = (v) => Array.isArray(v) && v.every(isScalar);
const isNumOrNumArray = (v) => isNumber(v) || (Array.isArray(v) && v.every(x => x === null || isNumber(x)));
const isFont = { size: isNonNegNumber, color: isString, family: isString };
const HOVERINFO_FLAGS = ['x', 'y', 'z', 'text', 'name'];
const isHoverinfo = (v) => isString(v) && (['all', 'none', 'skip'].includes(v) || v.split('+').every(f => HOVERINFO_FLAGS.includes(f)));
/** Pseudo-HTML the hover text renders: line breaks, and `<extra>` (the secondary label). */
const HOVER_TAGS = /<(\/?)([a-z]+)[^>]*>/gi;
const isHovertemplate = (v) => isString(v) && [...v.matchAll(HOVER_TAGS)].every(m => /^(br|extra)$/i.test(m[2]));
const isHoverText = (v) => (isScalar(v) && (typeof v !== 'string' || isPlainHoverText(v))) || (Array.isArray(v) && v.every(x => isScalar(x) && (typeof x !== 'string' || isPlainHoverText(x))));
const isPlainHoverText = (v) => [...v.matchAll(HOVER_TAGS)].every(m => /^br$/i.test(m[2]));
const isSpikemode = (v) => isString(v) && v.split('+').every(f => ['toaxis', 'across', 'marker'].includes(f));
const DASHES = ['solid', 'dot', 'dash', 'longdash', 'dashdot', 'longdashdot'];
const HOVERLABEL_SPEC = {
    bgcolor: isString,
    bordercolor: isString,
    font: isFont,
    namelength: (v) => Number.isInteger(v) && v >= -1,
    align: ['left', 'right', 'auto'],
};
const TRACE_COMMON = {
    type: true,
    name: IGNORED,
    visible: [true, false, 'legendonly'],
    x: isDataArray,
    y: isDataArray,
    showlegend: [true, false],
    legendgroup: isString,
    legendrank: isNumber,
    opacity: (v) => isNumber(v) && v >= 0 && v <= 1,
    hoverinfo: isHoverinfo,
    hovertemplate: isHovertemplate,
    hovertext: isHoverText,
    hoverlabel: HOVERLABEL_SPEC,
    xhoverformat: isString,
    yhoverformat: isString,
    customdata: (v) => Array.isArray(v),
    meta: IGNORED,
    uid: IGNORED,
};
export const SCATTER_SPEC = {
    ...TRACE_COMMON,
    type: ['scatter'],
    mode: ['lines', 'markers', 'lines+markers', 'none'],
    line: { color: isString, width: isNonNegNumber, dash: DASHES },
    marker: { color: isString, size: isNonNegNumber },
    connectgaps: [true, false],
    // hover-only without a `text` mode (bars draw `text`, which isn't supported)
    text: isHoverText,
};
export const BAR_SPEC = {
    ...TRACE_COMMON,
    type: ['bar'],
    orientation: ['v', 'h'],
    width: isNumOrNumArray,
    offset: isNumOrNumArray,
    marker: {
        color: (v) => isString(v) || (Array.isArray(v) && v.every(isString)),
        line: { color: isString, width: isNonNegNumber },
    },
};
const isAngle = (v) => isNumber(v);
const AXIS_SPEC = {
    type: ['linear', 'date', 'category'],
    categoryorder: ['trace'],
    tickangle: (v) => v === 'auto' || isAngle(v),
    autotickangles: (v) => Array.isArray(v) && v.length > 0 && v.every(isAngle),
    range: (v) => Array.isArray(v) && v.length === 2 && v.every(x => isNumber(x) || isString(x)),
    autorange: [true, false],
    rangemode: ['normal', 'tozero', 'nonnegative'],
    tickmode: ['auto', 'linear', 'array'],
    nticks: isNonNegNumber,
    dtick: (v) => isNumber(v) || isString(v),
    tick0: (v) => isNumber(v) || isString(v),
    tickformat: isString,
    tickvals: isDataArray,
    ticktext: (v) => Array.isArray(v) && v.every(isString),
    exponentformat: ['B', 'SI', 'e', 'E', 'none'],
    separatethousands: [true, false],
    minexponent: isNonNegNumber,
    showgrid: [true, false],
    gridcolor: isString,
    gridwidth: isNonNegNumber,
    zeroline: [true, false],
    zerolinecolor: isString,
    zerolinewidth: isNonNegNumber,
    showline: [true, false],
    linecolor: isString,
    linewidth: isNonNegNumber,
    ticks: ['outside', ''],
    ticklen: isNonNegNumber,
    tickwidth: isNonNegNumber,
    tickcolor: isString,
    tickfont: isFont,
    showticklabels: [true, false],
    title: { text: isString, font: isFont },
    color: isString,
    fixedrange: IGNORED,
    hoverformat: isString,
    showspikes: [true, false],
    spikemode: isSpikemode,
    spikethickness: isNonNegNumber,
    spikecolor: isString,
    spikedash: DASHES,
    spikesnap: ['data', 'cursor', 'hovered data'],
    automargin: [true, false],
    uirevision: IGNORED,
};
const TITLE_SPEC = {
    text: (v) => isString(v) && isPlainHoverText(v),
    font: isFont,
    x: isNumber,
    y: (v) => v === 'auto' || isNumber(v),
    xanchor: ['auto', 'left', 'center', 'right'],
    yanchor: ['auto', 'top', 'middle', 'bottom'],
    xref: ['container', 'paper'],
    yref: ['container', 'paper'],
    pad: { t: isNumber, r: isNumber, b: isNumber, l: isNumber },
    automargin: [false],
};
/** Paper-referenced legends only (`xref`/`yref: 'container'` and titles, `itemwidth`, `itemgap`,
 *  `valign`, `indentation`, `itemsizing`, `maxheight` are not modeled). Click behavior attrs are
 *  ignored: legend clicks are pltly's (hover/pin/solo), not plotly's toggle. */
const LEGEND_SPEC = {
    orientation: ['v', 'h'],
    x: isNumber,
    y: isNumber,
    xanchor: ['auto', 'left', 'center', 'right'],
    yanchor: ['auto', 'top', 'middle', 'bottom'],
    xref: ['paper'],
    yref: ['paper'],
    traceorder: ['normal', 'reversed', 'grouped', 'reversed+grouped', 'grouped+reversed'],
    tracegroupgap: isNonNegNumber,
    entrywidth: isNonNegNumber,
    entrywidthmode: ['pixels', 'fraction'],
    font: isFont,
    bgcolor: isString,
    bordercolor: isString,
    borderwidth: isNonNegNumber,
    visible: [true],
    itemclick: IGNORED,
    itemdoubleclick: IGNORED,
    groupclick: IGNORED,
    uirevision: IGNORED,
};
export const LAYOUT_SPEC = {
    width: isNonNegNumber,
    height: isNonNegNumber,
    autosize: IGNORED,
    margin: { l: isNonNegNumber, r: isNonNegNumber, t: isNonNegNumber, b: isNonNegNumber, pad: [0], autoexpand: [true, false] },
    xaxis: AXIS_SPEC,
    yaxis: AXIS_SPEC,
    paper_bgcolor: isString,
    plot_bgcolor: isString,
    font: isFont,
    colorway: (v) => Array.isArray(v) && v.length > 0 && v.every(isString),
    barmode: ['group', 'stack', 'overlay', 'relative'],
    bargap: (v) => isNumber(v) && v >= 0 && v <= 1,
    bargroupgap: (v) => isNumber(v) && v >= 0 && v <= 1,
    showlegend: [true, false],
    legend: LEGEND_SPEC,
    hovermode: ['x', 'closest', 'x unified', 'y unified', false],
    hoverlabel: HOVERLABEL_SPEC,
    hoverdistance: (v) => Number.isInteger(v) && v >= -1,
    spikedistance: (v) => Number.isInteger(v) && v >= -1,
    title: TITLE_SPEC,
    dragmode: IGNORED,
    uirevision: IGNORED,
    datarevision: IGNORED,
};
/** Special-cased values: the path is supported, but not with this value/shape. */
function describe(v) {
    const s = JSON.stringify(v);
    return s === undefined ? String(v) : s.length > 40 ? s.slice(0, 37) + '...' : s;
}
function walk(obj, spec, path, report) {
    for (const [key, value] of Object.entries(obj)) {
        if (value === undefined)
            continue;
        const attr = `${path}.${key}`;
        const node = spec[key];
        if (node === undefined) {
            report(attr);
        }
        else if (node === IGNORED) {
            continue;
        }
        else if (node === true) {
            continue;
        }
        else if (Array.isArray(node)) {
            if (!node.includes(value))
                report(attr, `value ${describe(value)}`);
        }
        else if (typeof node === 'function') {
            if (!node(value))
                report(attr, `value ${describe(value)}`);
        }
        else if (typeof value === 'string' && key === 'title') {
            // plotly accepts a bare string title (legacy shorthand for `title.text`)
            continue;
        }
        else if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
            walk(value, node, attr, report);
        }
        else {
            report(attr, `value ${describe(value)}`);
        }
    }
}
/**
 * Check `data` + `layout` against the supported subset. Reports each unsupported attribute via
 * `report` (default: throw `UnsupportedFeatureError`).
 */
export function validate(data, layout, report = (attr, detail) => { throw new UnsupportedFeatureError(attr, detail); }) {
    data.forEach(trace => {
        const type = trace.type ?? 'scatter';
        if (type === 'scatter')
            walk(trace, SCATTER_SPEC, 'scatter', report);
        else if (type === 'bar')
            walk(trace, BAR_SPEC, 'bar', report);
        else
            report(`${type}`, 'trace type');
    });
    walk(layout, LAYOUT_SPEC, 'layout', report);
}
