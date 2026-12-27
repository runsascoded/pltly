import type { LabelCoverage } from '../core/plot-modes.js';
/** One series' values, over the plot's x values; `null` where it has none. */
export interface BarLabelSeries {
    name: string;
    values: readonly (number | null)[];
}
export interface BarLabelsOpts {
    /** A value's text. Default: `fmtNum` (e.g. `1.2k`). */
    format?: (value: number) => string;
    /** `highs`: the label over an x's highest bar, from its value's text and its series' name. Default:
     *  `` `${text}<br>${name}` ``. */
    highText?: (text: string, name: string) => string;
    /** `highs`' font px (default 11). */
    highSize?: number;
    /** `all`'s font px (default 9). */
    allSize?: number;
    /** `all`: labels that overlap shrink, down to this font px, before they give way (`layout.bartextminsize`).
     *  Default: they keep their size. */
    minSize?: number;
    /** The labels' `textfont.shadow`: `'auto'` (a halo in the color contrasting theirs), a CSS `text-shadow`, or
     *  `'none'`. Default: `'auto'` for `all`, whose labels cross other bars and lines; none for `highs`. */
    shadow?: string;
}
/** What a bar trace takes from `barLabels`: its labels, and where they go. */
export interface BarLabelProps {
    text?: string[];
    textposition: 'outside';
    textangle: 0 | -90;
    /** (wider than its bar) */
    constraintext: 'none';
    /** (above the plot area, over the highest bars) */
    cliponaxis: false;
    textfont: {
        size: number;
        shadow?: string;
    };
}
export interface BarLabels {
    /** By series: spread into each one's bar trace. */
    traces: BarLabelProps[];
    /** Spread into the layout, for the SVG backend (plotly ignores these keys): labels draw over `layer: 'above'`
     *  shapes, e.g. a mean line, and over neighboring bars (`bartextlayer: 'above'`). For `all`, labels that overlap
     *  give way, the later series' staying (`annotationoverlap: 'hide'`, `bartextpriority`; plotly draws them all), and
     *  the plot's annotations give way to each other too, by `priority`. */
    layout: {
        bartextlayer: 'above';
        annotationoverlap?: 'hide';
        bartextpriority?: number;
        bartextminsize?: number;
    };
    /** Px the labels stand over the highest bar: add it to `margin.t`, for them to draw in. */
    room: number;
}
/**
 * Bars' value labels, for bars side by side (`barmode: 'group'`), by coverage:
 * - `none`: no text. The traces still say where labels would go (as `highs`'), for any an app adds, e.g. the hovered
 *   series'.
 * - `highs`: over each x's highest bar (ties: the later series'), its value and series' name, across its bar and
 *   wider than it. One label per x, so it works at any density.
 * - `all`: every bar's value (not zeros), turned to read bottom to top over its bar, with a halo (`shadow`). Where
 *   labels overlap, the earlier series' give way (or shrink first, with `minSize`), on the SVG backend.
 */
export declare function barLabels(series: readonly BarLabelSeries[], coverage: LabelCoverage, { format, highText, highSize, allSize, minSize, shadow, }?: BarLabelsOpts): BarLabels;
