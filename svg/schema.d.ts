/**
 * The plotly-subset schema `<SvgPlot>` accepts, and its validator.
 *
 * Inputs are the `data` / `layout` objects consumers already build for plotly (see
 * `specs/svg-backend.md` "API / migration posture"). Every attribute path the renderer understands is
 * listed explicitly below; anything else throws `UnsupportedFeatureError` naming the attribute (e.g.
 * `bar.textposition`), so each chart's migration surfaces its own gaps. `strict: false` downgrades
 * those to `console.warn` (the attribute is then ignored).
 *
 * Attributes marked `IGNORED` are accepted but have no effect (legend bookkeeping, interaction
 * flags, revision keys); they're listed so a consumer's existing figure passes validation. Hover
 * attributes are validated like the rest: `hovermode` (not `'y'`), `hoverinfo` flags,
 * `hovertemplate` / `hovertext` / scatter `text` (only `<br>` and `<extra>` markup), `hoverlabel`,
 * axis `hoverformat` and spikes.
 */
import type { AxisValue, ExponentFormat, TickMode } from './ticks';
import type { RangeMode } from './autorange';
export declare class UnsupportedFeatureError extends Error {
    readonly attribute: string;
    constructor(attribute: string, detail?: string);
}
export type Datum = number | string | null | undefined;
export type Visible = boolean | 'legendonly';
export type Dash = 'solid' | 'dot' | 'dash' | 'longdash' | 'dashdot' | 'longdashdot';
export interface HoverLabel {
    bgcolor?: string;
    bordercolor?: string;
    font?: {
        size?: number;
        color?: string;
        family?: string;
    };
    /** Max name length (`-1`: no limit; default 15, or -1 with a `hovertemplate`). */
    namelength?: number;
    align?: 'left' | 'right' | 'auto';
}
interface TraceBase {
    name?: string;
    visible?: Visible;
    x?: Datum[];
    y?: Datum[];
    showlegend?: boolean;
    legendgroup?: string;
    legendrank?: number;
    /** Whole-trace opacity (marks and legend symbol). */
    opacity?: number;
    /** `'all'`, `'none'`, `'skip'`, or `+`-joined `x`/`y`/`z`/`text`/`name`. */
    hoverinfo?: string;
    /** `%{x}`, `%{y:,.0f}`, `%{x|%b %Y}`, `%{customdata[0]}`, `%{fullData.name}`, `<br>`, `<extra>…</extra>`. */
    hovertemplate?: string;
    hovertext?: Datum | Datum[];
    customdata?: unknown[];
    hoverlabel?: HoverLabel;
    xhoverformat?: string;
    yhoverformat?: string;
}
export interface ScatterTrace extends TraceBase {
    type?: 'scatter';
    /** Default like plotly: `'lines+markers'` below 20 points, else `'lines'`. */
    mode?: 'lines' | 'markers' | 'lines+markers' | 'none';
    line?: {
        color?: string;
        width?: number;
        dash?: Dash;
    };
    marker?: {
        color?: string;
        size?: number;
    };
    connectgaps?: boolean;
    /** Hover text only (no `text` mode). */
    text?: Datum | Datum[];
}
export interface BarTrace extends TraceBase {
    type: 'bar';
    orientation?: 'v' | 'h';
    /** Bar width in position-axis data units (ms on date axes). */
    width?: number | number[];
    offset?: number | number[];
    marker?: {
        color?: string | string[];
        line?: {
            color?: string;
            width?: number;
        };
    };
}
export type Trace = ScatterTrace | BarTrace;
export interface AxisLayout {
    /** Autotyped when absent (plotly `axis_autotype`: mostly-date → date, mostly-text → category). */
    type?: 'linear' | 'date' | 'category';
    /** Category order: first-seen over the traces (`'trace'`, plotly's default) only. */
    categoryorder?: 'trace';
    /** Degrees (plotly `modHalf` into (-180, 180]), or `'auto'` (default): x labels rotate to the first
     *  `autotickangles` entry that stops them overlapping. */
    tickangle?: number | 'auto';
    /** Default `[0, 30, 90]` (x axes with `tickangle: 'auto'`). */
    autotickangles?: number[];
    /** Push the margins to fit the tick labels and title (plotly `automargin: true`). */
    automargin?: boolean;
    range?: [AxisValue, AxisValue];
    autorange?: boolean;
    rangemode?: RangeMode;
    tickmode?: TickMode;
    nticks?: number;
    dtick?: number | string;
    tick0?: AxisValue;
    tickformat?: string;
    tickvals?: AxisValue[];
    ticktext?: string[];
    exponentformat?: ExponentFormat;
    separatethousands?: boolean;
    minexponent?: number;
    showgrid?: boolean;
    gridcolor?: string;
    gridwidth?: number;
    zeroline?: boolean;
    zerolinecolor?: string;
    zerolinewidth?: number;
    showline?: boolean;
    linecolor?: string;
    linewidth?: number;
    ticks?: 'outside' | '';
    ticklen?: number;
    tickwidth?: number;
    tickcolor?: string;
    tickfont?: {
        size?: number;
        color?: string;
        family?: string;
    };
    showticklabels?: boolean;
    title?: string | {
        text?: string;
        font?: {
            size?: number;
            color?: string;
            family?: string;
        };
    };
    /** Axis-wide default color (lines, ticks, labels), plotly `ax.color`. */
    color?: string;
    /** d3 format for hover labels (default: `tickformat`, with hover precision). */
    hoverformat?: string;
    showspikes?: boolean;
    /** `toaxis`, `across`, `marker`, `+`-joined. */
    spikemode?: string;
    spikethickness?: number;
    spikecolor?: string;
    spikedash?: Dash;
    spikesnap?: 'data' | 'cursor' | 'hovered data';
}
export interface LegendLayout {
    orientation?: 'v' | 'h';
    x?: number;
    y?: number;
    xanchor?: 'auto' | 'left' | 'center' | 'right';
    yanchor?: 'auto' | 'top' | 'middle' | 'bottom';
    traceorder?: 'normal' | 'reversed' | 'grouped' | 'reversed+grouped' | 'grouped+reversed';
    tracegroupgap?: number;
    entrywidth?: number;
    entrywidthmode?: 'pixels' | 'fraction';
    font?: {
        size?: number;
        color?: string;
        family?: string;
    };
    bgcolor?: string;
    bordercolor?: string;
    borderwidth?: number;
}
/** `layout.title` (container- or paper-referenced; `automargin` isn't supported). */
export interface TitleLayout {
    /** `<br>` for line breaks (other pseudo-HTML isn't supported). */
    text?: string;
    font?: {
        size?: number;
        color?: string;
        family?: string;
    };
    x?: number;
    /** Default `'auto'`: centered in the top margin. */
    y?: number | 'auto';
    xanchor?: 'auto' | 'left' | 'center' | 'right';
    yanchor?: 'auto' | 'top' | 'middle' | 'bottom';
    xref?: 'container' | 'paper';
    yref?: 'container' | 'paper';
    pad?: {
        t?: number;
        r?: number;
        b?: number;
        l?: number;
    };
    automargin?: false;
}
export interface Layout {
    width?: number;
    height?: number;
    margin?: {
        l?: number;
        r?: number;
        t?: number;
        b?: number;
        pad?: number;
        autoexpand?: boolean;
    };
    xaxis?: AxisLayout;
    yaxis?: AxisLayout;
    paper_bgcolor?: string;
    plot_bgcolor?: string;
    font?: {
        family?: string;
        size?: number;
        color?: string;
    };
    colorway?: string[];
    barmode?: 'group' | 'stack' | 'overlay' | 'relative';
    bargap?: number;
    bargroupgap?: number;
    showlegend?: boolean;
    legend?: LegendLayout;
    /** Default `'closest'` (plotly's). `'y'` (rotated per-trace labels) is not supported. */
    hovermode?: 'x' | 'closest' | 'x unified' | 'y unified' | false;
    /** Pixels (`-1`: unlimited). Default 20. */
    hoverdistance?: number;
    /** Pixels (`-1`: unlimited). Default -1. */
    spikedistance?: number;
    hoverlabel?: HoverLabel;
    title?: string | TitleLayout;
}
type Check = true | readonly unknown[] | ((v: unknown) => boolean);
declare const IGNORED: "ignored";
interface SpecNode {
    [key: string]: Check | typeof IGNORED | SpecNode;
}
export declare const SCATTER_SPEC: SpecNode;
export declare const BAR_SPEC: SpecNode;
export declare const LAYOUT_SPEC: SpecNode;
export type Report = (attribute: string, detail?: string) => void;
/**
 * Check `data` + `layout` against the supported subset. Reports each unsupported attribute via
 * `report` (default: throw `UnsupportedFeatureError`).
 */
export declare function validate(data: readonly Trace[], layout: Layout, report?: Report): void;
export {};
