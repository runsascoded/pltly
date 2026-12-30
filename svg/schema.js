import { MARKER_SYMBOLS } from './symbols.js';
import { parseColor } from '../core/color.js';
import { isColorScale } from './colorscale-check.js';
import { spanStyle } from './text.js';
export class UnsupportedFeatureError extends Error {
    constructor(attribute, detail) {
        super(`${attribute}${detail ? ` (${detail})` : ''}`);
        this.attribute = attribute;
        this.name = 'UnsupportedFeatureError';
    }
}
/** The x axis a trace is on. */
export const xAxisIdOf = (t) => t.xaxis === 'x2' ? 'x2' : 'x';
/** The y axis a trace is on. */
export const yAxisIdOf = (t) => t.yaxis === 'y2' ? 'y2' : 'y';
const IGNORED = 'ignored';
const isNumber = (v) => typeof v === 'number' && isFinite(v);
const isNonNegNumber = (v) => isNumber(v) && v >= 0;
const isString = (v) => typeof v === 'string';
const isScalar = (v) => v === null || v === undefined || typeof v === 'number' || typeof v === 'string' || v instanceof Date;
const isAxisInput = (v) => isNumber(v) || isString(v) || v instanceof Date;
const isDataArray = (v) => Array.isArray(v) && v.every(isScalar);
const isNumOrNumArray = (v) => isNumber(v) || (Array.isArray(v) && v.every(x => x === null || isNumber(x)));
const isStringOrStringArray = (v) => isString(v) || (Array.isArray(v) && v.every(isString));
const isFont = { size: isNonNegNumber, color: isString, family: isString };
const isAngle = (v) => isNumber(v);
/** A colorbar's `x` / `y` (plotly: -2 to 3, on the paper). */
const isPaperPosition = (v) => isNumber(v) && v >= -2 && v <= 3;
/** plotly's `angle` coercion: a number, or a string that reads as one. */
const isAngleInput = (v) => isAngle(v) || (isString(v) && v.trim() !== '' && isFinite(+v));
const HOVERCROSS_SHOWS = ['none', 'row', 'column', 'row+column', 'column+row'];
const isHoverCrossShow = (v) => HOVERCROSS_SHOWS.includes(v);
const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
/** `HoverCrossStyle`'s keys' checks */
const HOVERCROSS_STYLE = {
    show: isHoverCrossShow,
    fade: v => v === false || isFraction(v),
    brighten: v => typeof v === 'boolean' || isFraction(v),
    widen: v => typeof v === 'boolean' || isNonNegNumber(v),
    outline: v => typeof v === 'boolean' || isNonNegNumber(v),
};
const HOVERINFO_FLAGS = ['x', 'y', 'z', 'text', 'name'];
const isHoverinfo = (v) => isString(v) && (['all', 'none', 'skip'].includes(v) || v.split('+').every(f => HOVERINFO_FLAGS.includes(f)));
/** Pseudo-HTML that renders: line breaks, bold, superscripts and subscripts, `<span style>` with the CSS
 *  `lineRuns` reads, and in hovertemplates `<extra>` (the secondary label). */
const HOVER_TAGS = /<(\/?)([a-z]+)[^>]*>/gi;
const SPAN_CSS = {
    'font-size': v => /^\d+(\.\d+)?px$/.test(v),
    color: v => v !== '',
    'font-weight': v => /^(normal|bold|bolder|lighter|[1-9]00)$/.test(v),
    'font-family': v => v !== '',
};
/** A tag of `tags`; a `<span>`'s only attribute is a `style` of `SPAN_CSS` declarations. */
const isMarkup = (tags) => (m) => {
    if (!tags.test(m[2]))
        return m[2].toLowerCase() === 'span' && (m[1] === '/' || isSpanOpen(m[0]));
    return true;
};
const isSpanOpen = (tag) => {
    if (tag.replace(/style\s*=\s*("[^"]*"|'[^']*')/i, '').replace(/^<span|>$/gi, '').trim())
        return false;
    return Object.entries(spanStyle(tag)).every(([k, v]) => SPAN_CSS[k]?.(v));
};
const isHovertemplate = (v) => isString(v) && [...v.matchAll(HOVER_TAGS)].every(isMarkup(/^(br|b|sup|sub|extra)$/i));
const isHovertemplates = (v) => isHovertemplate(v) || (Array.isArray(v) && v.every(t => t === null || t === undefined || isHovertemplate(t)));
const isHoverText = (v) => (isScalar(v) && (typeof v !== 'string' || isPlainHoverText(v))) || (Array.isArray(v) && v.every(x => isScalar(x) && (typeof x !== 'string' || isPlainHoverText(x))));
const isPlainHoverText = (v) => [...v.matchAll(HOVER_TAGS)].every(isMarkup(/^(br|b|sup|sub)$/i));
const oneOrEach = (check) => (v) => Array.isArray(v) ? v.every(check) : check(v);
const isFraction = (v) => isNumber(v) && v >= 0 && v <= 1;
/** plotly's flaglist: any of the flags, each once, or `'none'`. */
const isScatterMode = (v) => v === 'none' || (isString(v) && (() => {
    const flags = v.split('+');
    return new Set(flags).size === flags.length && flags.every(f => ['lines', 'markers', 'text'].includes(f));
})());
const isSpikemode = (v) => isString(v) && v.split('+').every(f => ['toaxis', 'across', 'marker'].includes(f));
const DASHES = ['solid', 'dot', 'dash', 'longdash', 'dashdot', 'longdashdot'];
const HOVERLABEL_SPEC = {
    bgcolor: isString,
    bordercolor: isString,
    font: isFont,
    namelength: (v) => Number.isInteger(v) && v >= -1,
    align: ['left', 'right', 'auto'],
};
/** Every trace type's, but `zorder` (which `scattergl` lacks). */
const TRACE_BASE = {
    type: true,
    name: IGNORED,
    visible: [true, false, 'legendonly'],
    x: isDataArray,
    y: isDataArray,
    showlegend: [true, false],
    legendgroup: isString,
    legendrank: isNumber,
    legendx: isAxisInput,
    opacity: isFraction,
    hoverinfo: isHoverinfo,
    hovertemplate: isHovertemplates,
    hovertext: isHoverText,
    hoverplacement: ['row', 'title'],
    hoverlabel: HOVERLABEL_SPEC,
    xhoverformat: isString,
    yhoverformat: isString,
    customdata: (v) => Array.isArray(v),
    xaxis: ['x', 'x2'],
    yaxis: ['y', 'y2'],
    meta: IGNORED,
    uid: IGNORED,
};
const TRACE_COMMON = { ...TRACE_BASE, zorder: (v) => Number.isInteger(v) };
const SCATTER_TEXT_POSITIONS = ['top', 'middle', 'bottom'].flatMap(v => ['left', 'center', 'right'].map(h => `${v} ${h}`));
const SCATTER_LINE_SPEC = { color: isString, width: isNonNegNumber, dash: DASHES, shape: ['linear', 'hv', 'vh', 'hvh', 'vhv'] };
const SCATTER_MARKER_SPEC = {
    color: isString,
    size: (v) => isNonNegNumber(v) || (Array.isArray(v) && v.every(s => s === null || isNumber(s))),
    sizemode: ['diameter', 'area'],
    sizeref: (v) => isNumber(v) && v > 0,
    sizemin: isNonNegNumber,
    opacity: isFraction,
    symbol: MARKER_SYMBOLS,
    line: { color: isString, width: isNonNegNumber },
};
export const LINE_SEGMENT_SPEC = { x: isAxisInput, color: isString, dash: DASHES, width: isNonNegNumber };
export const SCATTER_SPEC = {
    ...TRACE_COMMON,
    type: ['scatter'],
    mode: isScatterMode,
    // (each segment is checked against `LINE_SEGMENT_SPEC`, in `validate`)
    line: { ...SCATTER_LINE_SPEC, segments: (v) => Array.isArray(v) },
    marker: SCATTER_MARKER_SPEC,
    connectgaps: [true, false],
    text: isHoverText,
    texttemplate: (v) => isString(v) && isPlainHoverText(v),
    textposition: oneOrEach(v => SCATTER_TEXT_POSITIONS.includes(v)),
    textfont: { size: isNumOrNumArray, color: isStringOrStringArray, family: isString, shadow: isStringOrStringArray },
    cliponaxis: [true, false],
    fill: ['none', 'tozeroy', 'tozerox', 'tonexty', 'tonextx', 'toself', 'tonext'],
    fillcolor: isString,
    hoveron: ['points', 'fills', 'points+fills', 'fills+points'],
    stackgroup: isString,
    groupnorm: ['', 'fraction', 'percent'],
    stackgaps: ['infer zero', 'interpolate'],
    orientation: ['v'],
};
export const SCATTERGL_SPEC = {
    ...TRACE_BASE,
    type: ['scattergl'],
    mode: ['none', 'lines', 'markers', 'lines+markers', 'markers+lines'],
    line: SCATTER_LINE_SPEC,
    marker: SCATTER_MARKER_SPEC,
    connectgaps: [true, false],
    text: isHoverText,
};
const BAR_TEXT_SPEC = {
    text: isHoverText,
    texttemplate: (v) => isString(v) && isPlainHoverText(v),
    textposition: ['inside', 'outside', 'auto', 'none'],
    textfont: { size: isNumOrNumArray, color: isStringOrStringArray, family: isString, shadow: isStringOrStringArray },
    textangle: (v) => v === 'auto' || isAngle(v),
    constraintext: ['inside', 'outside', 'both', 'none'],
    constraintextto: ['bar', 'position'],
    insidetextanchor: ['end', 'middle', 'start'],
    cliponaxis: [true, false],
};
const BAR_MARKER_SPEC = {
    color: isStringOrStringArray,
    opacity: oneOrEach(v => v === null || isFraction(v)),
    line: { color: isString, width: isNonNegNumber },
    pattern: {
        shape: oneOrEach(v => ['', '/', '\\', 'x', '-', '|', '+', '.'].includes(v)),
        size: oneOrEach(isNonNegNumber),
        solidity: oneOrEach(isFraction),
        fillmode: ['replace', 'overlay'],
        fgcolor: isStringOrStringArray,
        bgcolor: isStringOrStringArray,
        fgopacity: isFraction,
    },
};
export const BAR_SPEC = {
    ...TRACE_COMMON,
    type: ['bar'],
    orientation: ['v', 'h'],
    width: isNumOrNumArray,
    offset: isNumOrNumArray,
    base: (v) => isScalar(v) || isDataArray(v),
    offsetgroup: isString,
    alignmentgroup: isString,
    marker: BAR_MARKER_SPEC,
    groupmean: [true, false],
    ...BAR_TEXT_SPEC,
};
const HISTOGRAM_BINS_SPEC = { start: isNumber, end: isNumber, size: (v) => isNumber(v) && v > 0 };
export const HISTOGRAM_SPEC = {
    ...TRACE_COMMON,
    type: ['histogram'],
    orientation: ['v', 'h'],
    histfunc: ['count', 'sum', 'avg', 'min', 'max'],
    histnorm: ['', 'percent', 'probability', 'density', 'probability density'],
    cumulative: { enabled: [true, false], direction: ['increasing', 'decreasing'], currentbin: ['include', 'exclude', 'half'] },
    xbins: HISTOGRAM_BINS_SPEC,
    ybins: HISTOGRAM_BINS_SPEC,
    nbinsx: (v) => Number.isInteger(v) && v >= 0,
    nbinsy: (v) => Number.isInteger(v) && v >= 0,
    bingroup: isString,
    offsetgroup: isString,
    alignmentgroup: isString,
    marker: BAR_MARKER_SPEC,
    ...BAR_TEXT_SPEC,
};
const isGrid = (v) => Array.isArray(v) && v.every(isDataArray);
const COLORBAR_SPEC = {
    highlight: ['near', 'above', 'below', false],
    highlightband: isFraction,
    orientation: ['v', 'h'],
    thickness: isNonNegNumber,
    thicknessmode: ['pixels', 'fraction'],
    len: isNonNegNumber,
    lenmode: ['fraction', 'pixels'],
    xref: ['paper', 'container'],
    yref: ['paper', 'container'],
    x: isPaperPosition,
    y: isPaperPosition,
    xanchor: ['left', 'center', 'right'],
    yanchor: ['top', 'middle', 'bottom'],
    xpad: isNonNegNumber,
    ypad: isNonNegNumber,
    outlinewidth: isNonNegNumber,
    outlinecolor: isString,
    borderwidth: isNonNegNumber,
    bordercolor: isString,
    bgcolor: isString,
    title: { text: isString, font: isFont, side: ['top', 'bottom', 'right'] },
    tickmode: ['auto', 'linear', 'array'],
    nticks: isNonNegNumber,
    dtick: (v) => isNumber(v) || isString(v),
    tick0: isNumber,
    tickvals: (v) => Array.isArray(v) && v.every(isNumber),
    ticktext: (v) => Array.isArray(v) && v.every(isString),
    tickformat: isString,
    exponentformat: ['B', 'SI', 'e', 'E', 'power', 'none'],
    separatethousands: [true, false],
    minexponent: isNonNegNumber,
    tickprefix: isString,
    ticksuffix: isString,
    showtickprefix: ['all', 'first', 'last', 'none'],
    showticksuffix: ['all', 'first', 'last', 'none'],
    tickfont: isFont,
    tickangle: (v) => v === 'auto' || isAngle(v),
    ticks: ['', 'outside', 'inside'],
    ticklen: isNonNegNumber,
    tickwidth: isNonNegNumber,
    tickcolor: isString,
    showticklabels: [true, false],
};
export const HEATMAP_SPEC = {
    ...TRACE_COMMON,
    type: ['heatmap'],
    z: isGrid,
    x0: isAxisInput,
    dx: isNumber,
    y0: isAxisInput,
    dy: isNumber,
    transpose: [true, false],
    zmin: isNumber,
    zmax: isNumber,
    zauto: [true, false],
    zmid: isNumber,
    colorscale: (v) => isColorScale(v),
    reversescale: [true, false],
    showscale: [true, false],
    colorbar: COLORBAR_SPEC,
    zsmooth: [false, 'fast'],
    xgap: isNonNegNumber,
    ygap: isNonNegNumber,
    hoverongaps: [true, false],
    hovercross: (v) => isHoverCrossShow(v) || (isObject(v) && Object.entries(v).every(([k, x]) => HOVERCROSS_STYLE[k]?.(x))),
    text: isGrid,
    hovertext: isGrid,
    zhoverformat: isString,
    showlegend: [false],
};
const AXIS_SPEC = {
    visible: [true, false],
    type: ['linear', 'log', 'date', 'category'],
    categoryorder: ['trace'],
    tickangle: (v) => v === 'auto' || isAngle(v),
    autotickangles: (v) => Array.isArray(v) && v.length > 0 && v.every(isAngle),
    // (plotly takes any values: one that isn't two finite ones autoranges, `scene.ts#isValidRange`. A single `null` is
    // its partial autorange)
    range: (v) => Array.isArray(v) && v.length === 2 && v.every(x => x === null || isAxisInput(x) || typeof x === 'number'),
    autorange: [true, false, 'min', 'max'],
    minallowed: (v) => isAxisInput(v) || typeof v === 'number',
    maxallowed: (v) => isAxisInput(v) || typeof v === 'number',
    rangemode: ['normal', 'tozero', 'nonnegative'],
    tickmode: ['auto', 'linear', 'array', 'sync'],
    nticks: isNonNegNumber,
    dtick: (v) => isNumber(v) || isString(v),
    tick0: isAxisInput,
    tickformat: isString,
    tickvals: isDataArray,
    ticktext: (v) => Array.isArray(v) && v.every(isString),
    exponentformat: ['B', 'SI', 'e', 'E', 'power', 'none'],
    separatethousands: [true, false],
    minexponent: isNonNegNumber,
    tickprefix: isString,
    ticksuffix: isString,
    showtickprefix: ['all', 'first', 'last', 'none'],
    showticksuffix: ['all', 'first', 'last', 'none'],
    showgrid: [true, false],
    gridcolor: isString,
    gridwidth: isNonNegNumber,
    griddash: DASHES,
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
    title: { text: isString, font: isFont, standoff: isNonNegNumber },
    color: isString,
    fixedrange: [true, false],
    hoverformat: isString,
    unifiedhovertitle: { text: isString },
    showspikes: [true, false],
    spikemode: isSpikemode,
    spikethickness: isNonNegNumber,
    spikecolor: isString,
    spikedash: DASHES,
    spikesnap: ['data', 'cursor', 'hovered data'],
    automargin: [true, false],
    uirevision: IGNORED,
    minor: {
        tickmode: ['auto', 'linear', 'array'],
        nticks: isNonNegNumber,
        dtick: (v) => isNumber(v) || isString(v),
        tick0: isAxisInput,
        tickvals: isDataArray,
        ticks: ['outside', ''],
        ticklen: isNonNegNumber,
        tickwidth: isNonNegNumber,
        tickcolor: isString,
        showgrid: [true, false],
        gridcolor: isString,
        gridwidth: isNonNegNumber,
        griddash: DASHES,
    },
};
const isDomain = (v) => Array.isArray(v) && v.length === 2 && v.every(isFraction) && v[0] < v[1];
const isAxisId = (v) => ['x', 'x2', 'y', 'y2'].includes(v);
const CONSTRAINT_SPEC = { scaleanchor: (v) => v === false || isAxisId(v), scaleratio: (v) => isNumber(v) && v > 0, constrain: ['range'] };
const X_AXIS_SPEC = { ...AXIS_SPEC, ...CONSTRAINT_SPEC, side: ['bottom'], anchor: ['y', 'y2'], domain: isDomain, constraintoward: ['left', 'center', 'right'] };
const Y_AXIS_BASE_SPEC = { ...AXIS_SPEC, ...CONSTRAINT_SPEC, side: ['left', 'right'], anchor: ['x', 'x2'], domain: isDomain, constraintoward: ['bottom', 'middle', 'top'] };
const Y_AXIS_SPEC = { ...Y_AXIS_BASE_SPEC, overlaying: [false] };
const Y2_AXIS_SPEC = { ...Y_AXIS_BASE_SPEC, overlaying: ['y', false], syncround: [true, false] };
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
/** pltly's floor for `legend.itemwidth` (plotly's is 30). */
export const MIN_LEGEND_ITEM_WIDTH = 8;
/** Legend titles, `itemgap`, `valign`, `indentation` and `itemsizing` are not modeled. Legend clicks are pltly's
 *  (hover / pin / solo, or toggle): `itemclick` takes plotly's `'toggleothers'` (pin), `'toggle'` or `false`, and
 *  `swatch` / `label` set each target's apart. */
const LEGEND_SPEC = {
    orientation: ['v', 'h'],
    x: isNumber,
    y: isNumber,
    xanchor: ['auto', 'left', 'center', 'right'],
    yanchor: ['auto', 'top', 'middle', 'bottom'],
    xref: ['paper', 'container'],
    yref: ['paper', 'container'],
    traceorder: ['normal', 'reversed', 'grouped', 'reversed+grouped', 'grouped+reversed'],
    tracegroupgap: isNonNegNumber,
    entrywidth: isNonNegNumber,
    entrywidthmode: ['pixels', 'fraction'],
    itemwidth: (v) => isNumber(v) && v >= MIN_LEGEND_ITEM_WIDTH,
    itemtextgap: isNonNegNumber,
    rows: ['balanced', 'fill'],
    font: isFont,
    bgcolor: isString,
    bordercolor: isString,
    borderwidth: isNonNegNumber,
    maxheight: isNonNegNumber,
    overflow: ['scroll', 'shrink'],
    scrollstart: ['start', 'end'],
    visible: [true, false],
    itemclick: ['toggleothers', 'toggle', false],
    swatch: { click: ['pin', 'toggle', false], hover: ['trace', 'group', false], tip: isString },
    label: { click: ['pin', 'toggle', false], hover: ['trace', 'group', false], tip: isString },
    showall: [true, false],
    placement: ['box', 'x'],
    poles: ['straight', 'bent'],
    minlanes: (v) => Number.isInteger(v) && v >= 0,
    itemdoubleclick: [false],
    groupclick: IGNORED,
    uirevision: IGNORED,
};
const isCoordinate = (v) => v === null || isAxisInput(v);
const SHAPE_SPEC = {
    type: ['line', 'rect', 'path'],
    xref: ['x', 'x2', 'paper'],
    yref: ['y', 'y2', 'paper'],
    x0: isCoordinate,
    x1: isCoordinate,
    y0: isCoordinate,
    y1: isCoordinate,
    path: isString,
    xsizemode: ['scaled', 'pixel'],
    ysizemode: ['scaled', 'pixel'],
    xanchor: isCoordinate,
    yanchor: isCoordinate,
    layer: ['above', 'below'],
    opacity: isFraction,
    fillcolor: isString,
    line: { color: isString, width: isNonNegNumber, dash: DASHES },
    visible: [true, false, 'legendonly'],
    name: isString,
    showlegend: [true, false],
    legendgroup: isString,
    legendrank: isNumber,
    legendx: isAxisInput,
    editable: [false],
};
const IMAGE_SPEC = {
    source: isString,
    xref: ['x', 'x2', 'paper'],
    yref: ['y', 'y2', 'paper'],
    x: isCoordinate,
    y: isCoordinate,
    sizex: isNonNegNumber,
    sizey: isNonNegNumber,
    xanchor: ['left', 'center', 'right'],
    yanchor: ['top', 'middle', 'bottom'],
    sizing: ['contain', 'fill', 'stretch'],
    layer: ['above', 'below'],
    opacity: isFraction,
    visible: [true, false],
    name: isString,
};
const ANNOTATION_SPEC = {
    text: (v) => isString(v) && isPlainHoverText(v),
    x: isCoordinate,
    y: isCoordinate,
    xref: ['x', 'x2', 'paper'],
    yref: ['y', 'y2', 'paper'],
    xanchor: ['auto', 'left', 'center', 'right'],
    yanchor: ['auto', 'top', 'middle', 'bottom'],
    xshift: isNumber,
    yshift: isNumber,
    showarrow: [true, false],
    // checked in `validate`, as far as it draws an arrow
    arrowhead: true,
    ax: isAxisInput,
    ay: isAxisInput,
    axref: ['pixel', 'x', 'x2'],
    ayref: ['pixel', 'y', 'y2'],
    arrowcolor: isString,
    arrowwidth: isNonNegNumber,
    arrowsize: isNonNegNumber,
    standoff: isNonNegNumber,
    align: ['left', 'center', 'right'],
    textangle: isAngleInput,
    font: isFont,
    bgcolor: isString,
    bordercolor: isString,
    borderwidth: isNonNegNumber,
    borderpad: isNonNegNumber,
    opacity: isFraction,
    visible: [true, false],
    hovertext: (v) => isString(v) && isPlainHoverText(v),
    hoverlabel: { bgcolor: isString, bordercolor: isString, font: isFont },
    captureevents: [true, false],
    priority: isNumber,
    name: isString,
};
export const LAYOUT_SPEC = {
    width: isNonNegNumber,
    height: isNonNegNumber,
    autosize: IGNORED,
    margin: { l: isNonNegNumber, r: isNonNegNumber, t: isNonNegNumber, b: isNonNegNumber, pad: [0], autoexpand: [true, false] },
    xaxis: X_AXIS_SPEC,
    xaxis2: X_AXIS_SPEC,
    yaxis: Y_AXIS_SPEC,
    yaxis2: Y2_AXIS_SPEC,
    paper_bgcolor: isString,
    plot_bgcolor: isString,
    font: isFont,
    colorway: (v) => Array.isArray(v) && v.length > 0 && v.every(isString),
    barmode: ['group', 'stack', 'overlay', 'relative'],
    barnorm: ['', 'fraction', 'percent'],
    bargap: isFraction,
    bargroupgap: isFraction,
    uniformtext: { mode: [false, 'hide', 'show'], minsize: isNonNegNumber, scope: ['plot', 'trace', 'label'] },
    bartextpad: ['fixed', 'scaled'],
    barautoangle: [90, -90],
    showlegend: [true, false],
    legend: LEGEND_SPEC,
    hovermode: ['x', 'closest', 'x unified', 'y unified', false],
    hoversubplots: ['single', 'overlaying', 'axis'],
    hoverlabel: HOVERLABEL_SPEC,
    hoverdistance: (v) => Number.isInteger(v) && v >= -1,
    spikedistance: (v) => Number.isInteger(v) && v >= -1,
    title: TITLE_SPEC,
    // items are checked one by one in `validate`
    shapes: (v) => Array.isArray(v),
    images: (v) => Array.isArray(v),
    annotations: (v) => Array.isArray(v),
    annotationoverlap: ['show', 'hide'],
    bartextpriority: isNumber,
    bartextminsize: isNonNegNumber,
    bartextlayer: ['traces', 'above'],
    groupmeans: {
        visible: [true, false],
        window: (v) => Number.isInteger(v) && v >= 1,
        line: { color: isString, width: isNonNegNumber, dash: DASHES, opacity: isFraction },
        underlay: { color: isString, width: isNonNegNumber, opacity: isFraction },
        hovertemplate: isString,
    },
    stacktotals: {
        visible: [true, false],
        texttemplate: isString,
        text: (v) => Array.isArray(v) && v.every(x => x === null || isString(x)),
        font: { ...isFont, color: (v) => isString(v) || (Array.isArray(v) && v.every(x => x === null || isString(x))) },
        pad: isNonNegNumber,
        priority: (v) => v === 'interest' || (Array.isArray(v) && v.every(isNumber)),
        soletext: ['hide', 'show'],
    },
    dragmode: ['pan', 'zoom', 'select', 'lasso', false],
    clickmode: ['event', 'none'],
    uirevision: IGNORED,
    datarevision: IGNORED,
    revision: IGNORED,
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
/** The axes something is on (plotly draws no others): a trace (a hidden one counts), a shape or an annotation; `x`
 *  and `y` when nothing is on either of a letter. */
export function usedAxes(data, layout) {
    const used = new Set(data.flatMap(t => [xAxisIdOf(t), yAxisIdOf(t)]));
    for (const { xref, yref } of [...layout.shapes ?? [], ...layout.annotations ?? []]) {
        if (xref && xref !== 'paper')
            used.add(xref);
        if (yref && yref !== 'paper')
            used.add(yref);
    }
    if (!used.has('x') && !used.has('x2'))
        used.add('x');
    if (!used.has('y') && !used.has('y2'))
        used.add('y');
    return used;
}
/** A shape's or annotation's `xref` when not given: the first x axis in use. */
export const defaultXRef = (used) => used.has('x') ? 'x' : 'x2';
/** A shape's or annotation's `yref` when not given: the first y axis in use. */
export const defaultYRef = (used) => used.has('y') ? 'y' : 'y2';
/** Every axis id, in plotly's order. */
export const AXIS_IDS = ['x', 'x2', 'y', 'y2'];
/** An axis's letter: which way it runs. */
export const letterOf = (id) => id.charAt(0);
/**
 * Check `data` + `layout` against the supported subset. Reports each unsupported attribute via
 * `report` (default: throw `UnsupportedFeatureError`).
 */
export function validate(data, layout, report = (attr, detail) => { throw new UnsupportedFeatureError(attr, detail); }) {
    data.forEach(trace => {
        const type = trace.type ?? 'scatter';
        if (type === 'scatter') {
            walk(trace, SCATTER_SPEC, 'scatter', report);
            const { line, stackgroup } = trace;
            if (line?.segments?.length && stackgroup)
                report('scatter.line.segments', 'with `stackgroup`');
            line?.segments?.forEach((s, i) => {
                walk(s, LINE_SEGMENT_SPEC, `scatter.line.segments[${i}]`, report);
                if (s.x === undefined)
                    report(`scatter.line.segments[${i}].x`, 'required');
            });
        }
        else if (type === 'bar')
            walk(trace, BAR_SPEC, 'bar', report);
        else if (type === 'scattergl')
            walk(trace, SCATTERGL_SPEC, 'scattergl', report);
        else if (type === 'histogram')
            walk(trace, HISTOGRAM_SPEC, 'histogram', report);
        else if (type === 'heatmap')
            walk(trace, HEATMAP_SPEC, 'heatmap', report);
        else
            report(`${type}`, 'trace type');
    });
    walk(layout, LAYOUT_SPEC, 'layout', report);
    const used = usedAxes(data, layout);
    layout.shapes?.forEach((s, i) => walk(s, SHAPE_SPEC, `layout.shapes[${i}]`, report));
    layout.images?.forEach((img, i) => walk(img, IMAGE_SPEC, `layout.images[${i}]`, report));
    layout.annotations?.forEach((a, i) => {
        const path = `layout.annotations[${i}]`;
        walk(a, ANNOTATION_SPEC, path, report);
        if (a.visible === false || a.showarrow === false)
            return;
        // (plotly draws the arrow at its color's opacity, so a transparent one hides any head)
        const unseen = a.arrowcolor !== undefined && parseColor(a.arrowcolor)?.a === 0;
        if (a.arrowhead !== 0 && !unseen)
            report(`${path}.arrowhead`, `${a.arrowhead === undefined ? 'default 1' : `value ${describe(a.arrowhead)}`}; only 0, a plain line, \`showarrow: false\`, or a transparent \`arrowcolor\``);
        if (a.axref !== undefined && a.axref !== 'pixel' && a.axref !== (a.xref ?? defaultXRef(used)))
            report(`${path}.axref`, 'differs from xref');
        if (a.ayref !== undefined && a.ayref !== 'pixel' && a.ayref !== (a.yref ?? defaultYRef(used)))
            report(`${path}.ayref`, 'differs from yref');
    });
}
